import { NextResponse } from 'next/server';
import { listScans } from '@/server/review-store';

export const runtime = 'nodejs';

export async function GET(): Promise<NextResponse> {
  const scans = await listScans();
  return NextResponse.json({ scans });
}
