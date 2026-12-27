/**
 * Benchmark on real, already-fixed vulnerabilities. See README.md for the method.
 *
 *   npm run benchmark                Semgrep rules only. Free.
 *   npm run benchmark -- --since 2026-07-01      Only cases published from this date, the held-out set.
 *   npm run benchmark -- --cases dev-cases.json  The older cases the rules are written against.
 *   npm run benchmark -- --cases app-cases.json  Vulnerabilities in applications.
 *   npm run benchmark -- --sheet     Also write labels.json, the alerts to label by hand. Free.
 *   npm run benchmark -- --estimate  Also print what --review would cost. Free.
 *   npm run benchmark -- --review    Also send the alerts to Claude. PAID.
 *
 * Downloaded code is only read, never executed.
 */
import 'dotenv/config';
import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { collectCandidates } from '../skills/vulnsift/scripts/scan.mjs';
import { reviewFinding } from '../src/scanner/claude';
import { costOf, modelInUse } from '../src/scanner/cost';
import { buildFindingPrompt, reviewContext, systemPrompt } from '../src/scanner/prompt';
import { stripComments } from '../src/scanner/strip-comments';
import type { SemgrepFinding } from '../src/scanner/types';
import { CLASSES, classesOf, findsBug, wilson, withoutCaseId, type BenchmarkCase } from './score';

const DIR = path.join(process.cwd(), 'benchmark');
const LABELS = path.join(DIR, 'labels.json');
// Inside node_modules, so git, ESLint and TypeScript all ignore it.
const CACHE = path.join(process.cwd(), 'node_modules', '.cache', 'vulnsift-benchmark');
const SHEET_SIZE = 40;
const SHEET_PER_REPO = 2; // so one large project cannot dominate

type Side = 'vulnerable' | 'fix';
interface Found {
  c: BenchmarkCase;
  /** Path inside the project. The advisory ID must never reach the model. */
  finding: SemgrepFinding;
  context: string;
}
type Verdict = 'real' | 'false_alarm' | 'unsure' | 'failed';
interface Label {
  url: string;
  id: string;
  ruleId: string;
  path: string;
  startLine: number;
  real: boolean | null;
  reason: string;
}

async function pool<T>(items: T[], size: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (next < items.length) await work(items[next++]);
  }));
}

/** Download the pinned files (once) and run the rules on them. */
async function alerts(cases: BenchmarkCase[], side: Side): Promise<Found[]> {
  const root = path.join(CACHE, side);
  const jobs = cases.flatMap((c) => c.files.map((f) => ({ c, file: f.path })));
  await pool(jobs, 12, async ({ c, file }) => {
    const base = path.join(root, c.id);
    const dest = path.resolve(base, file);
    if (!dest.startsWith(base + path.sep)) throw new Error(`Unsafe path in cases.json: ${file}`);
    if (await fs.access(dest).then(() => true, () => false)) return;
    const url = `https://raw.githubusercontent.com/${c.repo}/${c[side]}/${file.split('/').map(encodeURIComponent).join('/')}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Could not download ${url}: HTTP ${res.status}`);
    const text = await res.text();
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.writeFile(dest, text);
  });
  const { candidates, warnings } = await collectCandidates({
    target: root,
    files: jobs.map(({ c, file }) => `${c.id}/${file}`),
    rulesDir: path.join(process.cwd(), 'skills', 'vulnsift', 'rules'),
    clean: stripComments,
  });
  for (const w of warnings) console.error(`Warning (${side}): ${w}`);
  const byId = new Map(cases.map((c) => [c.id, c]));
  return candidates.map(({ file, code, context, scope, related, unseen, ...rest }) => {
    const [id, ...parts] = file.split(path.sep);
    const found = { c: byId.get(id)!, finding: { ...rest, filePath: parts.join('/'), codeSnippet: code }, context: reviewContext({ context, scope, related: withoutCaseId(related, id), unseen }) };
    if (found.context.includes(id)) throw new Error(`The advisory ID would reach the model: ${file}`);
    return found;
  });
}

const percent = (n: number) => `${Math.round(n * 100)}%`;
function rate(hits: number, total: number): string {
  const [low, high] = wilson(hits, total);
  return `${hits}/${total} (${percent(total ? hits / total : 0)}, 95% CI ${percent(low)}-${percent(high)})`;
}

/** Alerts that point at the published bug. */
function matching(found: Found[]): Found[] {
  return found.filter(({ c, finding }) =>
    classesOf(c).some((name) => findsBug(c, { ...finding, path: finding.filePath }, name)));
}

function printDetection(cases: BenchmarkCase[], found: Found[]): void {
  const hits = matching(found);
  console.log('\nBugs the rules point at, by class (a bug can belong to two classes)\n');
  for (const name of Object.keys(CLASSES)) {
    const inClass = cases.filter((c) => classesOf(c).includes(name));
    const caught = inClass.filter((c) => hits.some((h) => h.c === c && findsBug(c, { ...h.finding, path: h.finding.filePath }, name)));
    console.log(`  ${name.padEnd(30)} ${rate(caught.length, inClass.length)}`);
  }
  console.log(`  ${'all'.padEnd(30)} ${rate(new Set(hits.map((h) => h.c)).size, cases.length)}`);
}

async function writeSheet(fixed: Found[]): Promise<void> {
  if (await fs.access(LABELS).then(() => true, () => false)) {
    console.log('\nlabels.json already exists; not overwritten.');
    return;
  }
  const key = (f: Found) => `${f.c.id}:${f.finding.filePath}:${f.finding.startLine}:${f.finding.ruleId}`;
  // Hash order is a fixed shuffle nobody chose by looking at the code.
  const hash = (f: Found) => createHash('sha256').update(key(f)).digest('hex');
  const perRepo = new Map<string, number>();
  const picked: Label[] = [];
  for (const f of [...fixed].sort((a, b) => hash(a).localeCompare(hash(b)))) {
    const used = perRepo.get(f.c.repo) ?? 0;
    if (used >= SHEET_PER_REPO || picked.length >= SHEET_SIZE) continue;
    perRepo.set(f.c.repo, used + 1);
    const { filePath, startLine, endLine, ruleId } = f.finding;
    picked.push({
      url: `https://github.com/${f.c.repo}/blob/${f.c.fix}/${filePath.split('/').map(encodeURIComponent).join('/')}#L${startLine}-L${endLine}`,
      id: f.c.id, ruleId, path: filePath, startLine, real: null, reason: '',
    });
  }
  await fs.writeFile(LABELS, JSON.stringify(picked, null, 2) + '\n');
  console.log(`\nWrote ${picked.length} alerts to benchmark/labels.json. Set "real" to true or false for each, with a reason.`);
}

async function labelled(fixed: Found[]): Promise<{ found: Found; real: boolean }[]> {
  const labels: Label[] = JSON.parse(await fs.readFile(LABELS, 'utf8').catch(() => '[]'));
  return labels.flatMap((l) => {
    if (l.real === null) return [];
    const found = fixed.find((f) => f.c.id === l.id && f.finding.ruleId === l.ruleId && f.finding.filePath === l.path && f.finding.startLine === l.startLine);
    if (!found) throw new Error(`Label no longer matches an alert: ${l.id} ${l.path}:${l.startLine}`);
    return [{ found, real: l.real }];
  });
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { sheet: { type: 'boolean' }, estimate: { type: 'boolean' }, review: { type: 'boolean' }, cases: { type: 'string', default: 'cases.json' }, since: { type: 'string', default: '' } },
  });
  const all: BenchmarkCase[] = JSON.parse(await fs.readFile(path.join(DIR, values.cases), 'utf8'));
  const cases = all.filter((c) => c.published >= values.since);
  const needFixed = values.sheet || values.estimate || values.review;
  const [vulnerable, fixed] = await Promise.all([alerts(cases, 'vulnerable'), needFixed ? alerts(cases, 'fix') : []]);
  printDetection(cases, vulnerable);
  if (values.sheet) await writeSheet(fixed);
  if (!values.estimate && !values.review) return;

  const bugs = matching(vulnerable);
  const labels = await labelled(fixed);
  if (values.estimate) {
    const chars = [...bugs, ...labels.map((l) => l.found)]
      .reduce((n, f) => n + systemPrompt().length + buildFindingPrompt(f.finding, f.context).length, 0);
    console.log(`\n--review would send ${bugs.length} bug alerts and ${labels.length} labelled alerts: about ${Math.round(chars / 4)} input tokens.`);
  }
  if (!values.review) return;

  const verdicts = new Map<Found, { verdict: Verdict; explanation: string }>();
  const said = (f: Found, v: Verdict) => verdicts.get(f)?.verdict === v;
  const tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  await pool([...bugs, ...labels.map((l) => l.found)], 4, async (f) => {
    try {
      const { reviewed, usage } = await reviewFinding(f.finding, f.context);
      const verdict = reviewed.unreviewed ? 'failed' : reviewed.unsure ? 'unsure' : reviewed.confirmed ? 'real' : 'false_alarm';
      verdicts.set(f, { verdict, explanation: reviewed.llmExplanation });
      for (const key of ['input', 'output', 'cacheRead', 'cacheWrite'] as const) tokens[key] += usage[key] ?? 0;
    } catch (err) {
      console.error(`Review failed for ${f.c.id}: ${(err as Error).message}`);
      verdicts.set(f, { verdict: 'failed', explanation: '' });
    }
  });
  const bugCases = [...new Set(bugs.map((b) => b.c))];
  const kept = bugCases.filter((c) => bugs.some((b) => b.c === c && said(b, 'real')));
  const asked = bugCases.filter((c) => !kept.includes(c) && bugs.some((b) => b.c === c && said(b, 'unsure')));
  const noise = labels.filter((l) => !l.real);
  const real = labels.filter((l) => l.real);
  console.log('\nClaude review\n');
  console.log(`  Published bugs still reported      ${rate(kept.length, bugCases.length)}`);
  console.log(`  Published bugs marked unsure       ${rate(asked.length, bugCases.length)}`);
  console.log(`  Labelled real issues kept          ${rate(real.filter((l) => said(l.found, 'real')).length, real.length)}`);
  console.log(`  Labelled false alarms removed      ${rate(noise.filter((l) => said(l.found, 'false_alarm')).length, noise.length)}`);
  console.log(`  Alerts with no verdict             ${bugs.concat(labels.map((l) => l.found)).filter((f) => said(f, 'failed')).length}`);
  console.log(`  Tokens                             ${tokens.input + tokens.cacheRead + tokens.cacheWrite} input (${tokens.cacheRead} from cache) + ${tokens.output} output`);
  console.log(`  Cost                               ${costOf(tokens)?.toFixed(2) ?? 'unknown'} USD with ${modelInUse()}`);
  await fs.writeFile(
    path.join(DIR, 'review-results.json'),
    JSON.stringify([...verdicts].map(([f, v]) => ({ id: f.c.id, ruleId: f.finding.ruleId, path: f.finding.filePath, startLine: f.finding.startLine, ...v })), null, 2) + '\n',
  );
}

main().catch((err) => {
  console.error(`Benchmark failed: ${(err as Error).message}`);
  process.exit(1);
});
