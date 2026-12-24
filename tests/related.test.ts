/** The reviewer must see what a helper does, and be told when it cannot. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { collectCandidates, listRoutes } from '../skills/vulnsift/scripts/scan.mjs';
import { reviewContext } from '../src/scanner/prompt';

const skip = spawnSync('semgrep', ['--version']).status !== 0 && 'semgrep not installed';

const FILES: Record<string, string> = {
  'repo/src/app/api/notes/route.ts': `import { checkOwner } from '@/lib';
import guard from '../../../lib/guard.js';
import { checkAway } from '@/lib/away';
import { checkGone } from '@/lib/gone';
import type { Note } from '@/lib/types';

const checkLocal = (n: Note) => n.ok;

export async function GET(req: Request) {
  const { id } = await req.json();
  checkOwner(id); guard(id); checkAway(id); checkGone(id); checkLocal(id);
  return Response.json(await prisma.note.findUnique({ where: { id } }));
}
`,
  'repo/src/lib/index.ts': `export * from './owner';\n`,
  'repo/src/lib/owner.ts': `const password = "correct-horse-9";\nexport function checkOwner(id: string) {\n  const apiKey = "abcdefgh12345";\n  return true; // does nothing\n}\n`,
  'repo/src/lib/guard.ts': `export default function guard() {\n  throw new Error('no');\n}\n`,
  'repo/src/middleware.ts': `export function middleware() {}\n`,
  'outside.ts': `export function checkAway() { /* private */ }\n`,
};

test('a candidate carries the helpers it relies on, and names the ones it could not find', { skip }, async () => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'vulnsift-related-'));
  try {
    for (const [name, text] of Object.entries(FILES)) {
      await fs.mkdir(path.dirname(path.join(base, name)), { recursive: true });
      await fs.writeFile(path.join(base, name), text);
    }
    await fs.symlink(path.join(base, 'outside.ts'), path.join(base, 'repo/src/lib/away.ts'));
    const { candidates } = await collectCandidates({ target: path.join(base, 'repo'), rulesDir: 'skills/vulnsift/rules' });
    const c = candidates.find((x) => x.ruleId === 'idor-direct-id-query');
    assert.ok(c);
    assert.match(c.scope, /^export async function GET[\s\S]*\n}$/);
    const where = Object.fromEntries(c.related.map((r) => [r.name, `${r.file}:${r.line}`]));
    assert.deepEqual(where, {
      middleware: 'src/middleware.ts:1',
      checkOwner: 'src/lib/owner.ts:2', // through the index file
      default: 'src/lib/guard.ts:1', // imported as guard.js
      checkLocal: 'src/app/api/notes/route.ts:7',
    });
    assert.deepEqual(c.unseen, ['checkAway', 'checkGone'], 'a link out of the project is not followed');

    const text = reviewContext(c);
    assert.match(text, /does nothing/);
    assert.match(text, /not shown: checkAway, checkGone/);
    assert.doesNotMatch(text, /private|abcdefgh12345/);
  } finally {
    await fs.rm(base, { recursive: true, force: true });
  }
});

test('--routes lists handlers and which ones mention a check', { skip }, async () => {
  const { routes } = await listRoutes({ target: 'tests/fixtures', files: ['routes.js', 'app/api/users/route.ts'], routesDir: 'skills/vulnsift/routes' });
  const has = (code: RegExp) => routes.find((r) => code.test(r.code));
  assert.equal(has(/^app\.post\('\/projects'/)?.possibleCheck, null);
  assert.equal(has(/^app\.post\('\/files'/)?.possibleCheck, 'requireAuth');
  assert.ok(has(/^list: publicProcedure|^publicProcedure\.query/));
  assert.equal(routes.filter((r) => r.file.endsWith('route.ts')).length, 3);
});
