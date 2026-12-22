/** A scanned repo must not be able to make us read files outside itself. */
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { resolveInsideRoot } from '../skills/vulnsift/scripts/scan.mjs';

test('resolveInsideRoot only accepts regular files inside the root', async () => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'vulnsift-check-'));
  try {
    const repo = path.join(base, 'repo');
    await fs.mkdir(path.join(repo, 'src'), { recursive: true });
    await fs.mkdir(path.join(repo, '.git'));
    await fs.writeFile(path.join(repo, 'src', 'app.js'), 'ok\n');
    await fs.writeFile(path.join(repo, '..odd.js'), 'ok\n');
    await fs.writeFile(path.join(repo, '.git', 'config'), 'token\n');
    await fs.writeFile(path.join(base, 'server.env'), 'SECRET=1\n');
    await fs.symlink(path.join(base, 'server.env'), path.join(repo, 'abs-link.js'));
    await fs.symlink('../server.env', path.join(repo, 'rel-link.js'));
    await fs.symlink('src/app.js', path.join(repo, 'inside-link.js'));
    await fs.symlink('.git/config', path.join(repo, 'git-link.js'));
    await fs.symlink(path.join(base, 'missing'), path.join(repo, 'dangling.js'));
    const real = await fs.realpath(path.join(repo, 'src', 'app.js'));

    for (const ok of ['src/app.js', path.join(repo, 'src/app.js'), 'inside-link.js']) {
      assert.equal(await resolveInsideRoot(repo, ok), real, ok);
    }
    assert.ok(await resolveInsideRoot(repo, '..odd.js'), 'a name starting with two dots is still inside');
    for (const bad of [
      'abs-link.js', 'rel-link.js', '../server.env', path.join(base, 'server.env'),
      'dangling.js', 'src', '.', '.git/config', 'git-link.js',
    ]) {
      assert.equal(await resolveInsideRoot(repo, bad), null, bad);
    }
  } finally {
    await fs.rm(base, { recursive: true, force: true });
  }
});
