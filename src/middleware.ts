import { NextResponse, type NextRequest } from 'next/server';

/**
 * The finding-review tool is a local, single-user utility: it has no auth,
 * lists every scan in scan-results/, and reads source files from absolute
 * paths recorded in them. Deployed alongside the webhook it would hand all
 * of that to anyone with the URL, so in production it answers 404 unless
 * REVIEW_TOOL_ENABLED=1 is set deliberately (behind your own auth).
 */
export function middleware(req: NextRequest): NextResponse {
  const enabled =
    process.env.NODE_ENV !== 'production' || process.env.REVIEW_TOOL_ENABLED === '1';
  if (!enabled) return new NextResponse(null, { status: 404 });
  // With no auth, any website open in the same browser could post judgments.
  if (req.method !== 'GET' && req.headers.get('sec-fetch-site') === 'cross-site') {
    return new NextResponse(null, { status: 403 });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/review/:path*', '/api/review/:path*', '/api/scans/:path*', '/api/scan-file/:path*'],
};
