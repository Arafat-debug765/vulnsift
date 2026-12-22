import { NextResponse, type NextRequest } from 'next/server';
import { denyReviewAccess } from '@/server/review-access';

/** Guards the review tool, which has no login. */
export function middleware(req: NextRequest): NextResponse {
  return denyReviewAccess(req) ?? NextResponse.next();
}

export const config = {
  matcher: ['/review/:path*', '/api/review/:path*', '/api/scans/:path*', '/api/scan-file/:path*'],
};
