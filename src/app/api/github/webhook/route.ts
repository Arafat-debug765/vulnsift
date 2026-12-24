import { NextRequest, NextResponse, after } from 'next/server';
import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * GitHub App webhook: verifies the signature, scans the changed files of a
 * pull request and posts one comment.
 *
 * Octokit, Prisma and the scanner are imported inside the handlers:
 * `@octokit/app` is ESM-only and fails when Next evaluates this module at
 * build time.
 *
 * ponytail: scans run inside the request. Past about one scan a minute, move
 * them to a queue (Inngest, QStash).
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const MAX_BODY_BYTES = 25 * 1024 * 1024; // GitHub's own payload limit
const GIT_TIMEOUT_MS = 120_000;
const MAX_ATTEMPTS = 3; // a commit whose scan fails costs money each time
const STALE_MS = 15 * 60_000; // past maxDuration, so the process has died

/** The body as text, or null once it passes the limit. The sender is not verified yet. */
async function readBody(req: NextRequest): Promise<string | null> {
  // Content-Length can be missing or wrong, so count what arrives.
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = req.body?.getReader();
  for (let part = await reader?.read(); part && !part.done; part = await reader?.read()) {
    size += part.value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader?.cancel();
      return null;
    }
    chunks.push(part.value);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const secret = process.env.GITHUB_APP_WEBHOOK_SECRET;
  if (!secret) {
    console.error('GITHUB_APP_WEBHOOK_SECRET is not set');
    return NextResponse.json({ error: 'Webhook is not configured' }, { status: 503 });
  }
  const signature = req.headers.get('x-hub-signature-256');
  const event = req.headers.get('x-github-event');
  if (!signature || !event) {
    return NextResponse.json({ error: 'Missing headers' }, { status: 400 });
  }
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) {
    return NextResponse.json({ error: 'Payload too large' }, { status: 413 });
  }

  const body = await readBody(req);
  if (body === null) return NextResponse.json({ error: 'Payload too large' }, { status: 413 });
  const { Webhooks } = await import('@octokit/webhooks');
  const verified = await new Webhooks({ secret }).verify(body, signature).catch(() => false);
  if (!verified) return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });

  try {
    const payload = JSON.parse(body);
    if (event === 'installation' && payload.action === 'created') {
      await saveInstallation(payload.installation, payload.repositories);
    } else if (event === 'installation_repositories') {
      // Removed repos need no handling: GitHub stops sending their events.
      await saveInstallation(payload.installation, payload.repositories_added);
    } else if (event === 'pull_request' && ['opened', 'reopened', 'synchronize'].includes(payload.action)) {
      // after() keeps the function alive once the response is sent.
      after(() => handlePullRequest(payload).catch((err) => console.error('PR scan failed:', (err as Error).message)));
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Webhook handler error:', (err as Error).message);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

async function saveInstallation(installation: any, repos: any[] = []): Promise<void> {
  const { prisma } = await import('@/server/db');
  const account = { accountLogin: installation.account.login, accountType: installation.account.type };
  await prisma.installation.upsert({
    where: { id: installation.id },
    create: { id: installation.id, ...account },
    update: account,
  });
  for (const repo of repos) {
    const data = { fullName: repo.full_name, isPrivate: repo.private, installationId: installation.id };
    await prisma.repo.upsert({
      where: { githubId: BigInt(repo.id) },
      create: { githubId: BigInt(repo.id), ...data },
      update: data,
    });
  }
}

/**
 * Anyone can install a public GitHub App, and every scan spends the host's
 * Claude credit, so free installations stop at a monthly limit.
 * ponytail: count-then-create can overshoot by a few parallel scans; use a
 * transaction if billing ever depends on it.
 */
async function overQuota(installationId: number): Promise<boolean> {
  const { prisma } = await import('@/server/db');
  const limit = Number(process.env.FREE_TIER_SCANS_PER_MONTH || 50);
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const used = await prisma.scan.count({
    where: { repo: { installationId, installation: { plan: 'free' } }, startedAt: { gte: monthStart } },
  });
  return !(used < limit); // a limit that is not a number blocks, not allows
}

async function handlePullRequest(payload: any): Promise<void> {
  const { prisma } = await import('@/server/db');
  const { getInstallationOctokit, getInstallationToken, postScanComment } = await import('@/server/github');
  const { isIncomplete, scan } = await import('@/scanner');

  const installationId: number = payload.installation.id;
  const owner: string = payload.repository.owner.login;
  const repo: string = payload.repository.name;
  const prNumber: number = payload.pull_request.number;
  const commitSha: string = payload.pull_request.head.sha;
  if (!/^[0-9a-f]{40,64}$/.test(commitSha)) throw new Error('Unexpected commit SHA format');

  const repoRecord = await prisma.repo.findUnique({ where: { githubId: BigInt(payload.repository.id) } });
  if (!repoRecord || repoRecord.installationId !== installationId) {
    console.warn(`${owner}/${repo} is not registered for this installation; ignoring PR ${prNumber}`);
    return;
  }
  // GitHub redelivers webhooks, and a delivery can be replayed.
  const earlier = await prisma.scan.findMany({ where: { repoId: repoRecord.id, prNumber, commitSha } });
  const over = (s: { status: string; startedAt: Date }) =>
    s.status === 'failed' || (s.status === 'running' && Date.now() - s.startedAt.getTime() > STALE_MS);
  if (!earlier.every(over) || earlier.length >= MAX_ATTEMPTS) return;
  if (await overQuota(installationId)) {
    console.warn(`Installation ${installationId} reached its monthly scan limit; skipping PR ${prNumber}`);
    return;
  }

  // Two deliveries at once pick the same attempt number, and the database accepts one.
  const record = await prisma.scan.create({
    data: { repoId: repoRecord.id, prNumber, commitSha, attempt: earlier.length, status: 'running' },
  }).catch((err) => {
    if (err?.code === 'P2002') return null;
    throw err;
  });
  if (!record) return;
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vulnsift-'));
  try {
    const octokit = await getInstallationOctokit(installationId);
    const files = await octokit.paginate(octokit.pulls.listFiles, {
      owner, repo, pull_number: prNumber, per_page: 100,
    });
    const changedFiles = files.filter((f) => f.status !== 'removed').map((f) => f.filename);

    const token = await getInstallationToken(installationId, payload.repository.id);
    await runGit(['init', '--quiet', dir]);
    await runGit(['-C', dir, 'fetch', '--quiet', '--depth', '1', `https://github.com/${owner}/${repo}.git`, commitSha], token);
    await runGit(['-C', dir, 'checkout', '--quiet', '--detach', 'FETCH_HEAD']);

    const result = await scan({ target: dir, changedFiles });
    if (payload.pull_request.changed_files > files.length) {
      result.warnings = [...(result.warnings ?? []), `GitHub listed only ${files.length} of ${payload.pull_request.changed_files} changed files; the rest were not scanned.`];
    }
    const { stats } = result;
    await prisma.scan.update({
      where: { id: record.id },
      data: {
        status: isIncomplete(result) ? 'incomplete' : 'complete',
        completedAt: new Date(),
        semgrepFindings: stats.semgrepFindings,
        confirmedFindings: stats.confirmedFindings,
        falsePositives: stats.falsePositives,
        durationMs: stats.durationMs,
        inputTokens: stats.tokensUsed.input + (stats.tokensUsed.cacheRead ?? 0) + (stats.tokensUsed.cacheWrite ?? 0),
        outputTokens: stats.tokensUsed.output,
        findings: {
          create: result.findings.map((f) => ({
            ruleId: f.ruleId,
            category: f.category,
            severity: f.severity,
            filePath: f.filePath,
            startLine: f.startLine,
            endLine: f.endLine,
            confirmed: f.confirmed,
            confidence: f.confidence,
            explanation: f.llmExplanation,
            suggestedFix: f.suggestedFix,
          })),
        },
      },
    });
    await postScanComment({ installationId, owner, repo, prNumber, result });
  } catch (err) {
    await prisma.scan.update({
      where: { id: record.id },
      data: { status: 'failed', errorMessage: (err as Error).message.slice(0, 1000), completedAt: new Date() },
    });
    throw err;
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * Run git with a minimal environment. The token is passed as a header through
 * the environment, so it never reaches argv, `.git/config` (which sits inside
 * the scanned folder) or an error message.
 */
function runGit(args: string[], token?: string): Promise<void> {
  const env: Record<string, string> = {
    PATH: process.env.PATH ?? '',
    // Ignore the host's git config. The shared temp folder must not supply one either.
    HOME: os.devNull,
    GIT_CONFIG_GLOBAL: os.devNull,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_TERMINAL_PROMPT: '0',
    GIT_LFS_SKIP_SMUDGE: '1',
  };
  if (token) {
    env.GIT_CONFIG_COUNT = '1';
    env.GIT_CONFIG_KEY_0 = 'http.https://github.com/.extraheader';
    env.GIT_CONFIG_VALUE_0 = `AUTHORIZATION: basic ${Buffer.from(`x-access-token:${token}`).toString('base64')}`;
  }
  return new Promise((resolve, reject) => {
    const proc = spawn('git', args, { stdio: ['ignore', 'ignore', 'pipe'], env: env as NodeJS.ProcessEnv, timeout: GIT_TIMEOUT_MS });
    let stderr = '';
    proc.stderr.on('data', (c) => { if (stderr.length < 10_000) stderr += c; });
    proc.on('error', reject);
    proc.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`git failed (${code ?? 'timed out'}): ${stderr.slice(0, 500)}`))));
  });
}
