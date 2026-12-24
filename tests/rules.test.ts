/**
 * Every bundled rule must fire on known-bad code and stay quiet on safe code.
 * Skipped when semgrep isn't installed (CI installs it).
 */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { collectCandidates } from '../skills/vulnsift/scripts/scan.mjs';

const RULES = 'skills/vulnsift/rules';
const skip = spawnSync('semgrep', ['--version']).status !== 0 && 'semgrep not installed';
const scan = (target: string, files?: string[]) => collectCandidates({ target, files, rulesDir: RULES });

async function tempRepo(files: Record<string, string>): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vulnsift-rules-'));
  for (const [name, content] of Object.entries(files)) {
    await fs.mkdir(path.dirname(path.join(dir, name)), { recursive: true });
    await fs.writeFile(path.join(dir, name), content);
  }
  return dir;
}

test('rules match the annotated fixtures exactly', { skip }, async () => {
  const files = ['express.js', 'routes.js', 'app/api/users/route.ts'];
  const expected: string[] = [];
  for (const f of files) {
    const lines = (await fs.readFile(path.join('tests/fixtures', f), 'utf8')).split('\n');
    lines.forEach((l, i) => {
      const id = l.match(/^\s*\/\/ ruleid: ([\w-]+)$/)?.[1];
      if (id) expected.push(`${f}:${i + 2} ${id}`);
    });
  }
  const { candidates } = await scan('tests/fixtures', files);
  assert.deepEqual(candidates.map((c) => `${c.file}:${c.startLine} ${c.ruleId}`).sort(), expected.sort());
});

test('secret rules fire on every key format, and output is masked', { skip }, async () => {
  // Built at runtime so no key-shaped string is committed.
  const body = 'aB3dE5fG7hJ9kL1mN3pQ5rS7tU9vW1xY3zA5bC7d';
  const keys: Record<string, string> = {
    'hardcoded-anthropic-key': 'sk-' + 'ant-api03-' + body,
    'hardcoded-openai-key': 'sk-' + 'proj-' + body,
    'hardcoded-aws-key': 'AKI' + 'A' + 'ABCDEFGH12345678',
    'hardcoded-github-token': 'gh' + 'p_' + body,
    'hardcoded-stripe-key': 'sk' + '_live_' + body,
    'hardcoded-private-key': '-----BEGIN ' + 'PRIVATE KEY-----\\n' + body,
    'hardcoded-database-url': 'postgres://admin:' + body + '@db.example.com/app',
  };
  const dir = await tempRepo(
    Object.fromEntries(Object.entries(keys).map(([id, k]) => [`tests/${id}.js`, `const x = "${k}";\n`])),
  );
  try {
    const { candidates } = await scan(dir, Object.keys(keys).map((id) => `tests/${id}.js`));
    assert.deepEqual(candidates.map((c) => c.ruleId).sort(), Object.keys(keys).sort());
    assert.ok(!JSON.stringify(candidates).includes(body.slice(0, 20)), 'secret leaked into output');
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('a pull request cannot hide a file from the scan', { skip }, async () => {
  const dir = await tempRepo({
    'a.js': "exec('ping ' + req.query.h); // nosemgrep\n",
    '.gitignore': 'a.js\n',
    '.semgrepignore': 'a.js\n',
    // Over Semgrep's default 1 MB limit.
    'big.js': `// ${'pad '.repeat(250)}\n`.repeat(1_200) + "exec('ping ' + req.query.h);\n",
  });
  execFileSync('git', ['init', '-q', dir]);
  try {
    const { candidates, warnings } = await scan(dir, ['a.js', 'big.js', 'gone.js']);
    assert.deepEqual(candidates.map((c) => c.file).sort(), ['a.js', 'big.js']);
    assert.match(warnings.join('\n'), /1 listed file/, 'an unscanned file must be reported');
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('an empty file list scans nothing', { skip }, async () => {
  assert.equal((await scan('tests/fixtures', [])).candidates.length, 0);
});
