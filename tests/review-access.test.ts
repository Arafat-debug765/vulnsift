/** The review tool has no login, so this guard is all that protects it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { denyReviewAccess } from '../src/server/review-access';

const env = process.env as Record<string, string | undefined>;

function status(mode: string, enabled: string, host: string, method = 'GET', site = 'same-origin') {
  env.NODE_ENV = mode;
  env.REVIEW_TOOL_ENABLED = enabled;
  const req = new Request('http://x/api/scans', { method, headers: { host, 'sec-fetch-site': site } });
  return denyReviewAccess(req)?.status ?? 'allowed';
}

test('denyReviewAccess allows local use only, unless enabled on purpose', () => {
  const saved = { NODE_ENV: env.NODE_ENV, REVIEW_TOOL_ENABLED: env.REVIEW_TOOL_ENABLED };
  try {
    for (const host of ['localhost:3000', '127.0.0.1:3000', '[::1]:3000']) {
      assert.equal(status('development', '', host), 'allowed', host);
    }
    for (const host of ['evil.test:3000', 'localhost.evil.test', '127.0.0.1.evil.test', '']) {
      assert.equal(status('development', '', host), 403, host);
    }
    assert.equal(status('development', '', 'localhost:3000', 'POST', 'cross-site'), 403);
    assert.equal(status('development', '', 'localhost:3000', 'POST', 'same-site'), 403, 'another port on localhost');
    assert.equal(status('development', '', 'localhost:3000', 'POST'), 'allowed');
    assert.equal(status('production', '', 'localhost:3000'), 404);
    assert.equal(status('production', '1', 'tool.example.com'), 'allowed');
    assert.equal(status('production', '1', 'tool.example.com', 'POST', 'cross-site'), 403);
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete env[key];
      else env[key] = value;
    }
  }
});
