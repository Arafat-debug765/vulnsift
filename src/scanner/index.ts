import { promises as fs } from 'node:fs';
import path from 'node:path';
import { collectCandidates } from '../../skills/vulnsift/scripts/scan.mjs';
import { reviewFinding, type Review } from './claude';
import { reviewContext } from './prompt';
import type { ReviewedFinding, ScanInput, ScanResult, SemgrepFinding } from './types';

const RULES_DIR = path.join(process.cwd(), 'skills', 'vulnsift', 'rules');
const CONCURRENCY = 4;

/** Caps spend per scan: a PR can be written to trigger thousands of matches. */
const DEFAULT_MAX_REVIEWS = 100;

type Reviewer = (finding: SemgrepFinding, context: string) => Promise<Review>;

export function unreviewed(finding: SemgrepFinding, reason: string): ReviewedFinding {
  return { ...finding, confirmed: false, unreviewed: true, confidence: 'low', llmExplanation: reason };
}

function maxReviews(): number {
  const n = Number(process.env.VULNSIFT_MAX_REVIEWS || DEFAULT_MAX_REVIEWS);
  if (!Number.isInteger(n) || n < 1) throw new Error('VULNSIFT_MAX_REVIEWS must be a positive whole number.');
  return n;
}

/** Semgrep finds candidates, then Claude confirms or rejects each one. */
export async function scan(input: ScanInput, review: Reviewer = reviewFinding): Promise<ScanResult> {
  const startedAt = Date.now();
  const limit = maxReviews();
  const { candidates, filesScanned, warnings } = await collectCandidates({
    target: input.target,
    files: input.changedFiles,
    rulesDir: RULES_DIR,
  });

  const findings: ReviewedFinding[] = new Array(candidates.length);
  const tokensUsed = { input: 0, output: 0 };
  let next = 0;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < candidates.length) {
        const i = next++;
        const { file, code, context, scope, related, unseen, ...rest } = candidates[i];
        const finding: SemgrepFinding = { ...rest, filePath: file, codeSnippet: code };
        if (i >= limit) {
          findings[i] = unreviewed(finding, `Not reviewed: over the limit of ${limit} reviews per scan.`);
          continue;
        }
        try {
          const result = await review(finding, reviewContext({ context, scope, related, unseen }));
          findings[i] = result.reviewed;
          tokensUsed.input += result.usage.input;
          tokensUsed.output += result.usage.output;
        } catch (err) {
          // Log the reason only: SDK error objects can carry request details.
          console.error(`Review failed for ${file}:${finding.startLine}: ${(err as Error).message}`);
          findings[i] = unreviewed(finding, 'Not reviewed: the request to Claude failed.');
        }
      }
    }),
  );

  const confirmed = findings.filter((f) => f.confirmed).length;
  const skipped = findings.filter((f) => f.unreviewed).length;
  const unsure = findings.filter((f) => f.unsure).length;
  const real = await fs.realpath(input.target);
  return {
    root: (await fs.stat(real)).isFile() ? path.dirname(real) : real,
    findings,
    warnings,
    stats: {
      filesScanned,
      semgrepFindings: findings.length,
      confirmedFindings: confirmed,
      falsePositives: findings.length - confirmed - skipped - unsure,
      unsure,
      unreviewed: skipped,
      durationMs: Date.now() - startedAt,
      tokensUsed,
    },
  };
}

/** True when the scan could not reach a verdict on everything it should have. */
export function isIncomplete(result: ScanResult): boolean {
  return Boolean(result.stats.unreviewed || result.warnings?.length);
}
