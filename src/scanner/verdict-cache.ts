import { createHmac, timingSafeEqual } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { modelInUse } from './cost';
import { systemPrompt } from './prompt';
import type { ReviewedFinding, SemgrepFinding } from './types';

type Verdict = Pick<ReviewedFinding, 'confirmed' | 'unsure' | 'confidence' | 'llmExplanation' | 'suggestedFix'>;

/**
 * Verdicts from earlier runs, so unchanged code is not paid for on every push.
 *
 * Entries are signed with the API key. A CI cache can be written by other jobs,
 * and a forged "false alarm" would hide a real bug. A changed file, model or
 * criteria gives a new ID, so an old verdict never applies to new code.
 */
export async function openCache(file = process.env.VULNSIFT_CACHE) {
  const secret = process.env.ANTHROPIC_API_KEY;
  if (!file || !secret) return null;
  const sign = (text: string) => createHmac('sha256', secret).update(text).digest('hex');
  const idOf = (finding: SemgrepFinding, context: string) =>
    sign(JSON.stringify(['id', modelInUse(), systemPrompt(), finding, context]));
  const macOf = (id: string, verdict: Verdict) => sign(JSON.stringify(['verdict', id, verdict]));

  const old: Record<string, { verdict: Verdict; mac: string }> =
    await fs.readFile(file, 'utf8').then(JSON.parse).catch(() => null) ?? {};
  const used: typeof old = {}; // only these are saved, so the file does not grow forever

  return {
    get(finding: SemgrepFinding, context: string): Verdict | null {
      const id = idOf(finding, context);
      const entry = Object.hasOwn(old, id) ? old[id] : null;
      if (!entry?.verdict || typeof entry.mac !== 'string') return null;
      const [a, b] = [Buffer.from(entry.mac), Buffer.from(macOf(id, entry.verdict))];
      if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
      used[id] = entry;
      return entry.verdict;
    },
    set(finding: SemgrepFinding, context: string, r: ReviewedFinding): void {
      if (r.unreviewed) return;
      const id = idOf(finding, context);
      // Through JSON, so the signed text is the same after it is read back.
      const verdict: Verdict = JSON.parse(JSON.stringify({
        confirmed: r.confirmed, unsure: r.unsure, confidence: r.confidence,
        llmExplanation: r.llmExplanation, suggestedFix: r.suggestedFix,
      }));
      used[id] = { verdict, mac: macOf(id, verdict) };
    },
    async save(): Promise<void> {
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, JSON.stringify(used), { mode: 0o600 });
    },
  };
}
