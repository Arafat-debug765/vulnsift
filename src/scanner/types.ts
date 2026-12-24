import type { Usage } from './cost';

/** Shared types for the scan pipeline. */

export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';

/** A Semgrep match, before review. Secrets in the code are already masked. */
export interface SemgrepFinding {
  ruleId: string;
  category: string;
  message: string;
  severity: Severity;
  /** Relative to the scan target. */
  filePath: string;
  startLine: number;
  endLine: number;
  codeSnippet: string;
}

export interface ReviewedFinding extends SemgrepFinding {
  /** True only when Claude confirmed it as a real issue. */
  confirmed: boolean;
  /**
   * True when no verdict was reached (API error, refusal, unusable reply or
   * over the review limit). Never count these as false positives: they are
   * reported, so a failed review cannot look like a clean scan.
   */
  unreviewed?: boolean;
  /** True when the answer depends on code Claude was not shown. A person must check it. */
  unsure?: boolean;
  llmExplanation: string;
  suggestedFix?: string;
  confidence: 'high' | 'medium' | 'low';
}

export interface ScanInput {
  /** Directory or file to scan. */
  target: string;
  /** Limit the scan to these files. An empty list scans nothing. */
  changedFiles?: string[];
}

export interface ScanResult {
  /** Real path of the scanned folder; `filePath`s are relative to it. */
  root?: string;
  findings: ReviewedFinding[];
  /** Reasons the coverage was incomplete. */
  warnings?: string[];
  stats: {
    filesScanned: number;
    semgrepFindings: number;
    confirmedFindings: number;
    falsePositives: number;
    unreviewed?: number;
    unsure?: number;
    durationMs: number;
    tokensUsed: Usage;
  };
}
