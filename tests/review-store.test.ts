/** The local review tool must not show files outside the scan, or dotfiles. */
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { readSourceContext } from '../src/server/review-store';

test('readSourceContext shows scanned source only', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vulnsift-review-'));
  try {
    await fs.writeFile(path.join(dir, 'a.js'), 'one\ntwo\nthree\n');
    await fs.writeFile(path.join(dir, '.env'), 'SECRET=1\n');
    await fs.symlink('.env', path.join(dir, 'link.js'));
    await fs.symlink('/etc/hosts', path.join(dir, 'hosts.js'));
    assert.deepEqual(await readSourceContext(dir, 'a.js', 2, 2, 0), { lines: ['two'], firstLineNumber: 2 });
    for (const bad of ['.env', 'link.js', 'hosts.js', '/etc/hosts', '../../../etc/hosts']) {
      assert.equal(await readSourceContext(dir, bad, 1, 1), null, bad);
    }
    assert.equal(await readSourceContext('/', 'etc/hosts', 1, 1), null);
    assert.equal(await readSourceContext(undefined, 'package.json', 1, 1), null);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
