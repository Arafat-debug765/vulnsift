/** Attacks on VulnSift itself: leaks, injection, hidden code, slow input and runaway cost. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { redactSecrets } from '../skills/vulnsift/scripts/redact.mjs';
import { scan } from '../src/scanner';
import { parseVerdict, type Review } from '../src/scanner/claude';
import { safeText } from '../src/scanner/comment';
import { costOf } from '../src/scanner/cost';
import { stripComments } from '../src/scanner/strip-comments';
import type { SemgrepFinding } from '../src/scanner/types';

const skip = spawnSync('semgrep', ['--version']).status !== 0 && 'semgrep not installed';
const V = 'Zq8xW3nT5yRk2LmP9vBc7Hd4'; // made up

async function withRepo(files: Record<string, string>, run: (dir: string) => Promise<void>, env: Record<string, string> = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vulnsift-sec-'));
  const saved = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));
  Object.assign(process.env, env);
  try {
    for (const [name, text] of Object.entries(files)) {
      await fs.mkdir(path.dirname(path.join(dir, name)), { recursive: true });
      await fs.writeFile(path.join(dir, name), text);
    }
    await run(dir);
  } finally {
    for (const [k, v] of Object.entries(saved)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
    await fs.rm(dir, { recursive: true, force: true });
  }
}

const reply = (finding: SemgrepFinding, confirmed = true): Review => ({
  reviewed: { ...finding, confirmed, confidence: 'high', llmExplanation: 'why' },
  usage: { input: 1000, output: 1000 },
});

test('secrets of every common shape are masked', () => {
  const shapes = [
    `STRIPE_SECRET=${V}`, `export API_TOKEN=${V}`, `const t = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTYifQ.${V}"`,
    `{ Authorization: "Bearer ${V}" }`, `Authorization: 'Basic ${V}=='`, `const password = "correct horse ${V}"`,
    `const secret = process.env.SECRET || "${V}"`, `secretAccessKey = "${V}${V}"`, `accessKey: "${V}"`, `credentials: "${V}"`,
    `https://hooks.slack.com/services/T0000/B0000/${V}`, `SG.${V}.${V}`, `npm_${V}`, `glpat-${V}`, `AccountKey=${V}==;`,
    `const password: string = "${V}"`, `jwt.verify(x, "${V}")`, `GOCSPX-${V}`, `https://x.co/?api_key=${V}`, `postgres://u:${V}@db/x`,
    `sk-ant-api03-${V}`, `{"client_secret": "${V}"}`, `-----BEGIN RSA PRIVATE KEY-----\n${V}\n-----END RSA PRIVATE KEY-----`,
  ];
  for (const s of shapes) assert.ok(!redactSecrets(s).includes(V), s);
  assert.ok(!redactSecrets(`db:\n  password: ${V}\n`, 'config/app.yaml').includes(V), 'yaml');
  assert.ok(!redactSecrets(`db_password = ${V}\n`, '.env').includes(V), '.env');
});

test('masking leaves the code a reviewer needs', () => {
  for (const code of [
    'const token = req.headers.authorization;', 'const tokenUrl = `https://${req.query.host}/token`;',
    'password = hashedPassword2\n', 'if (!token) return res.status(401).end();', 'exec(`ls ${req.query.dir}`)',
    'db.query("SELECT * FROM users WHERE id = " + id)',
  ]) assert.equal(redactSecrets(code), code);
});

test('hostile input cannot make masking slow', () => {
  for (const unit of ['://a:', 'secret', '-----BEGIN A', 'token ', '"aA1', 'eyJaaaaaaaaa.', '?key', 'KEY_', 'password"\'] ']) {
    const started = Date.now();
    redactSecrets(unit.repeat(1_000_000 / unit.length), 'a.yaml');
    assert.ok(Date.now() - started < 3000, `${unit}: ${Date.now() - started} ms for 1 MB`);
  }
});

test('comments are removed, and code cannot be passed off as a comment', () => {
  const code = [
    '#!/usr/bin/env node', '/** validated upstream */', 'const a = "http://x/*"; // safe', 'const re = /\\/*/; evil(a);',
    'const t = `', '/*`; evil(t); const u = `', '*/ // text`;', 'f(/* reviewed */ a, // ok', '  b);', 'const v = <p>// shown</p>; /* end */', '// last',
  ].join('\n');
  const out = stripComments('a.tsx', code);
  assert.equal(out.split('\n').length, code.split('\n').length);
  for (const gone of ['validated', 'safe', 'reviewed', 'ok', 'end', 'last']) assert.ok(!out.includes(gone), gone);
  for (const kept of ['"http://x/*"', 'evil(a)', 'evil(t)', '*/ // text`', '// shown']) assert.ok(out.includes(kept), kept);
  assert.match(out, /f\(\s+a,\s+b\);/);
  assert.equal(stripComments('a.yaml', '# keep'), '# keep');
});

test('text from Claude cannot carry a secret, a hidden character or a terminal code', () => {
  assert.ok(!parseVerdict(`{"verdict":"real","explanation":"key is sk-ant-${V}"}`)?.llmExplanation.includes(V));
  assert.equal(safeText('a\u202Eb\u001b[31m\u200bc\n::error::x'), 'ab[31mc ::error::x');
});

test('the reviewer sees no comments, except when the match is inside one', { skip }, async () => {
  await withRepo({
    'a.js': 'const { exec } = require("child_process");\napp.get("/x", requireAuth, (req, res) => {\n  // SEC-12: input validated by the gateway\n  exec("ls " + req.query.dir);\n});\n',
    'b.js': `// postgres://admin:${V}@db.internal/app\nconst b = 1;\n`,
  }, async (dir) => {
    const seen: Record<string, string> = {};
    await scan({ target: dir }, async (f, context) => {
      seen[f.filePath] = f.codeSnippet + context;
      return reply(f);
    });
    assert.match(seen['a.js'], /exec\("ls "/);
    assert.doesNotMatch(seen['a.js'], /SEC-12/);
    assert.match(seen['b.js'], /admin:\[redacted\]@db/);
  });
});

test('a file written to be slow does not stall the scan', { skip }, async () => {
  const names = Array.from({ length: 60_000 }, (_, i) => `n${i}`).join(',');
  await withRepo({
    'a.js': `exec(\`ls \${process.argv[2]}\`);\nconst x = "${'://a:'.repeat(200_000)}";\n`,
    'b.js': `app.get("/x", (req, res) => { exec(\`ls \${req.query.a}\`); f(${names}); });\n${'const z = 1;\n'.repeat(20_000)}`,
  }, async (dir) => {
    const started = Date.now();
    const result = await scan({ target: dir }, async (f) => reply(f));
    assert.ok(result.findings.length >= 2);
    assert.ok(Date.now() - started < 30_000, `${Date.now() - started} ms`);
  });
});

const THREE = Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f'].map((n) => [`${n}.js`, `app.get("/${n}", requireAuth, (req, res) => exec("${n} " + req.query.q));\n`]));

test('a spending limit stops the scan, and says so', { skip }, async () => {
  assert.equal(costOf({ input: 1e6, output: 1e6, cacheRead: 1e6, cacheWrite: 1e6 }, 'claude-opus-5-5'), 29.2);
  await withRepo(THREE, async (dir) => {
    let calls = 0;
    const result = await scan({ target: dir }, async (f) => (calls++, reply(f)));
    assert.ok(calls < 6, `${calls} calls`); // four run at once, so it can go slightly over
    assert.equal(result.stats.unreviewed, 6 - calls);
    assert.match(result.findings.at(-1)!.llmExplanation, /spending limit/);
  }, { VULNSIFT_MAX_COST_USD: '0.02', CLAUDE_MODEL: 'claude-opus-5-5' });
  await withRepo(THREE, (dir) => assert.rejects(scan({ target: dir }, async (f) => reply(f)), /price of made-up is not known/),
    { VULNSIFT_MAX_COST_USD: '1', CLAUDE_MODEL: 'made-up' });
});

test('unchanged code is not paid for twice, and a planted verdict is ignored', { skip }, async () => {
  const store = await fs.mkdtemp(path.join(os.tmpdir(), 'vulnsift-cache-'));
  const file = path.join(store, 'sub', 'verdicts.json');
  try {
    await withRepo(THREE, async (dir) => {
      const run = async () => {
        let calls = 0;
        const result = await scan({ target: dir }, async (f) => (calls++, reply(f)));
        return { calls, confirmed: result.stats.confirmedFindings };
      };
      assert.deepEqual(await run(), { calls: 6, confirmed: 6 });
      assert.deepEqual(await run(), { calls: 0, confirmed: 6 });

      await fs.appendFile(path.join(dir, 'a.js'), 'exec("z " + req.query.z);\n');
      assert.ok((await run()).calls >= 1, 'changed code is reviewed again');

      const saved = JSON.parse(await fs.readFile(file, 'utf8'));
      const ids = Object.keys(saved);
      for (const id of ids) saved[id].verdict.confirmed = false;
      await fs.writeFile(file, JSON.stringify(saved));
      assert.equal((await run()).calls, ids.length, 'an edited verdict fails its signature');

      const good = JSON.parse(await fs.readFile(file, 'utf8'));
      good[ids[0]] = good[ids[1]];
      await fs.writeFile(file, JSON.stringify(good));
      assert.equal((await run()).calls, 1, 'a verdict moved to other code fails too');

      await fs.writeFile(file, 'not json');
      assert.equal((await run()).calls, ids.length);
      process.env.ANTHROPIC_API_KEY = 'other-key';
      assert.equal((await run()).calls, ids.length, 'another key cannot sign for this one');
    }, { VULNSIFT_CACHE: file, ANTHROPIC_API_KEY: 'test-key' });
  } finally {
    await fs.rm(store, { recursive: true, force: true });
  }
});

test('the webhook rejects an oversized body without a Content-Length, and a wrong signature', async () => {
  process.env.GITHUB_APP_WEBHOOK_SECRET = 'test';
  const { POST } = await import('../src/app/api/github/webhook/route');
  const { NextRequest } = await import('next/server');
  const send = (chunks: number) => {
    let sent = 0;
    const body = new ReadableStream({ pull: (c) => (sent++ < chunks ? c.enqueue(new Uint8Array(1024 * 1024)) : c.close()) });
    return POST(new NextRequest('http://x/api/github/webhook', {
      method: 'POST', body, duplex: 'half', headers: { 'x-hub-signature-256': `sha256=${'0'.repeat(64)}`, 'x-github-event': 'ping' },
    } as ConstructorParameters<typeof NextRequest>[1]));
  };
  assert.equal((await send(40)).status, 413);
  assert.equal((await send(1)).status, 401);
});
