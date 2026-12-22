import { NextRequest, NextResponse } from 'next/server';
import { denyReviewAccess } from '@/server/review-access';
import { saveJudgment, type Judgment } from '@/server/review-store';
import { z } from 'zod';

export const runtime = 'nodejs';

const JudgmentSchema = z.object({
  scanId: z.string().max(200).regex(/^[a-zA-Z0-9_][a-zA-Z0-9._-]*$/),
  findingIndex: z.number().int().nonnegative(),
  verdict: z.enum(['true_positive', 'false_positive', 'unsure']),
  wouldRecommendOnPr: z.enum(['yes', 'no']),
  fixQuality: z.enum(['correct', 'partial', 'wrong', 'na']),
  notes: z.string().max(2000),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  const denied = denyReviewAccess(req);
  if (denied) return denied;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = JudgmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid payload', details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const judgment: Judgment = {
    ...parsed.data,
    judgedAt: new Date().toISOString(),
  };

  await saveJudgment(judgment);
  return NextResponse.json({ ok: true, judgment });
}
