import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changedRanges, classesOf, findsBug, wilson, withoutCaseId, type BenchmarkCase } from '../benchmark/score';

test('changedRanges maps a diff to lines in the old file', () => {
  const patch = '@@ -10,4 +10,4 @@\n a\n-b\n-c\n+B\n d\n@@ -30,2 +30,3 @@\n x\n+new\n y\n\\ No newline at end of file';
  assert.deepEqual(changedRanges(patch), [[11, 12], [30, 30]]);
});

test('an alert counts only with the right class, file and lines', () => {
  const c = { cwes: ['CWE-78'], files: [{ path: 'a.js', changed: [[5, 6]] }] } as unknown as BenchmarkCase;
  const alert = { ruleId: 'exec-with-user-input', path: 'a.js', startLine: 6, endLine: 9 };
  assert.deepEqual(classesOf(c), ['command injection']);
  assert.equal(findsBug(c, alert, 'command injection'), true);
  assert.equal(findsBug(c, { ...alert, startLine: 7 }, 'command injection'), false);
  assert.equal(findsBug(c, { ...alert, path: 'b.js' }, 'command injection'), false);
  assert.equal(findsBug(c, { ...alert, ruleId: 'open-redirect' }, 'command injection'), false);
});

test('wilson stays inside 0..1 and is not certain at the extremes', () => {
  const [low, high] = wilson(0, 40);
  assert.equal(low, 0);
  assert.ok(high > 0.05 && high < 0.12);
});

test('helper paths lose the advisory ID, which the model must never see', () => {
  const id = 'GHSA-aaaa-bbbb-cccc';
  const helpers = [{ name: 'check', file: `${id}/src/auth.ts`, line: 3, code: 'x' }, { name: 'other', file: 'src/a.ts', line: 1, code: 'y' }];
  assert.deepEqual(withoutCaseId(helpers, id).map((h) => h.file), ['src/auth.ts', 'src/a.ts']);
  assert.equal(helpers[0].file, `${id}/src/auth.ts`, 'the input is not changed');
});
