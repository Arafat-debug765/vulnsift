/** Scoring for the benchmark. Pure functions, so they can be tested without network or API calls. */

/** Weakness classes VulnSift claims to cover: the CWEs that define each one and the rules that should catch it. */
export const CLASSES: Record<string, { cwes: string[]; rules: RegExp }> = {
  'command injection': { cwes: ['CWE-77', 'CWE-78'], rules: /^(exec-.*|eval-user-input)$/ },
  'code injection': { cwes: ['CWE-94', 'CWE-95'], rules: /^(exec-.*|eval-user-input)$/ },
  'SQL injection': { cwes: ['CWE-89'], rules: /^(raw-sql-with-user-input|sql-.*)$/ },
  SSRF: { cwes: ['CWE-918'], rules: /^(fetch-with-user-input|fetch-url-parameter)$/ },
  'open redirect': { cwes: ['CWE-601'], rules: /^open-redirect(-prefix-check)?$/ },
  'IDOR / missing authorization': { cwes: ['CWE-639', 'CWE-862'], rules: /^(idor-.*|missing-auth-check-in-api-route|route-without-auth|public-procedure-mutation)$/ },
  'missing authentication': { cwes: ['CWE-306'], rules: /^(missing-auth-check-in-api-route|route-without-auth|public-procedure-mutation)$/ },
  'permissive CORS': { cwes: ['CWE-942'], rules: /^insecure-cors-wildcard$/ },
  'hardcoded secret': { cwes: ['CWE-798'], rules: /^(hardcoded-.*|client-side-env-secret)$/ },
};

export interface BenchmarkCase {
  id: string;
  repo: string;
  published: string;
  severity: string;
  cwes: string[];
  /** Commit just before the fix, and the fix itself. */
  vulnerable: string;
  fix: string;
  /** Files the fix changed; `changed` holds [first, last] line ranges in the vulnerable version. */
  files: { path: string; changed: [number, number][] }[];
}

/** Cases are downloaded into folders named after their advisory. The model must not see that name, so take it off helper paths. */
export function withoutCaseId<T extends { file: string }>(helpers: T[], id: string): T[] {
  return helpers.map((h) => (h.file.startsWith(`${id}/`) ? { ...h, file: h.file.slice(id.length + 1) } : h));
}

export interface Alert {
  ruleId: string;
  path: string;
  startLine: number;
  endLine: number;
}

export function classesOf(c: Pick<BenchmarkCase, 'cwes'>): string[] {
  return Object.keys(CLASSES).filter((name) => CLASSES[name].cwes.some((cwe) => c.cwes.includes(cwe)));
}

/** An alert finds the bug only if a rule for the right class fires on a line the fix changed. */
export function findsBug(c: BenchmarkCase, alert: Alert, className: string): boolean {
  const file = c.files.find((f) => f.path === alert.path);
  return Boolean(
    file &&
      CLASSES[className].rules.test(alert.ruleId) &&
      file.changed.some(([first, last]) => alert.startLine <= last && alert.endLine >= first),
  );
}

/** Line ranges in the old file touched by a unified diff. Pure insertions count as the line they follow. */
export function changedRanges(patch: string): [number, number][] {
  const lines = new Set<number>();
  let old = 0;
  let removedInRun = false;
  for (const line of patch.split('\n')) {
    const header = line.match(/^@@ -(\d+)/);
    if (header) {
      old = Number(header[1]);
      removedInRun = false;
    } else if (line.startsWith('-')) {
      lines.add(old++);
      removedInRun = true;
    } else if (line.startsWith('+')) {
      if (!removedInRun) lines.add(Math.max(1, old - 1));
    } else if (!line.startsWith('\\')) {
      old++;
      removedInRun = false;
    }
  }
  const ranges: [number, number][] = [];
  for (const n of [...lines].sort((a, b) => a - b)) {
    const last = ranges.at(-1);
    if (last && n <= last[1] + 1) last[1] = n;
    else ranges.push([n, n]);
  }
  return ranges;
}

/** 95% Wilson interval, which stays sensible for small samples and for 0% or 100%. */
export function wilson(hits: number, total: number): [number, number] {
  if (total === 0) return [0, 1];
  const z = 1.96;
  const p = hits / total;
  const d = 1 + (z * z) / total;
  const mid = (p + (z * z) / (2 * total)) / d;
  const half = (z * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total))) / d;
  return [Math.max(0, mid - half), Math.min(1, mid + half)];
}
