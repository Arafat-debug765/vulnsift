import { NextResponse } from 'next/server';

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

/**
 * Returns the response that refuses a request to the review tool, or null
 * when it may go ahead.
 *
 * The tool is a local, single-user utility with no login: it lists every scan
 * in scan-results/ and shows source code. In production it answers 404 unless
 * REVIEW_TOOL_ENABLED=1 is set deliberately, behind your own auth.
 *
 * The middleware calls this for pages and APIs. The API routes call it again,
 * so a wrong matcher or a middleware bypass does not expose the data.
 */
export function denyReviewAccess(req: Request): NextResponse | null {
  if (process.env.REVIEW_TOOL_ENABLED !== '1') {
    if (process.env.NODE_ENV === 'production') return new NextResponse(null, { status: 404 });
    // A website can point its own domain at 127.0.0.1 and read local servers
    // (DNS rebinding). The Host header still carries that domain.
    if (!LOCAL_HOST.test(req.headers.get('host') ?? '')) return new NextResponse(null, { status: 403 });
  }
  // With no login, any website open in the same browser could post judgments.
  // "same-site" includes every other port on localhost.
  if (req.method !== 'GET' && !['same-origin', 'none', null].includes(req.headers.get('sec-fetch-site'))) {
    return new NextResponse(null, { status: 403 });
  }
  return null;
}
