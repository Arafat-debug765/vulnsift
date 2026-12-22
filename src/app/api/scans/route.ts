import { NextResponse, type NextRequest } from 'next/server';
import { denyReviewAccess } from '@/server/review-access';
import { listScans } from '@/server/review-store';

export const runtime = 'nodejs';

export async function GET(req: NextRequest): Promise<NextResponse> {
  const denied = denyReviewAccess(req);
  if (denied) return denied;
  const scans = await listScans();
  return NextResponse.json({ scans });
}
