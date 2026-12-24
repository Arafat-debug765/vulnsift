/**
 * Rebuilds cases.json from the GitHub Advisory Database. Needs a signed-in `gh`.
 * Stores commit IDs and line numbers only, never other projects' code.
 *
 *   npx tsx benchmark/collect.ts                      The benchmark, cases.json
 *   npx tsx benchmark/collect.ts --before 2026-07-01 --out dev-cases.json
 *                                                     Older cases for writing rules against
 *   npx tsx benchmark/collect.ts --apps               Applications, app-cases.json
 */
import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { parseArgs, promisify } from 'node:util';
import { changedRanges, CLASSES, type BenchmarkCase } from './score';

const run = promisify(execFile);
const MAX_FILES = 6; // larger fixes mix in unrelated changes
const COMMIT_URL = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/commit\/([0-9a-f]{7,40})/;
const SOURCE = /\.(js|ts|mjs|cjs|jsx|tsx)$/;
// A fix that also touches these is probably not a JavaScript bug.
const OTHER_LANGUAGE = /\.(php|py|go|java|kt|rb|cs|rs|c|cc|cpp|h|swift|ex|scala|pl|lua)$/;
const APPS_SINCE = '2025-01-01';
const NOT_SOURCE = /(^|\/)(tests?|__tests__|spec|dist|build|examples?|vendor|node_modules)\/|\.(test|spec|min|d)\./;

async function gh(endpoint: string): Promise<any> {
  return JSON.parse((await run('gh', ['api', endpoint], { maxBuffer: 100_000_000 })).stdout);
}

/** Advisories GitHub has not matched to a package. Most are applications people deploy, not libraries. */
async function appAdvisories(cwe: string): Promise<any[]> {
  const filter = '.[] | select(any(.references[]?; contains("/commit/"))) | {ghsa_id, published_at, severity, cwes, references}';
  const { stdout } = await run('gh', ['api', '--paginate', '--jq', filter,
    `/advisories?type=unreviewed&cwes=${cwe.slice(4)}&per_page=100&published=>=${APPS_SINCE}`], { maxBuffer: 100_000_000 });
  return stdout.split('\n').filter(Boolean).map((line) => JSON.parse(line));
}

async function pool<T, R>(items: T[], size: number, work: (item: T) => Promise<R | null>): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (next < items.length) {
        const result = await work(items[next++]);
        if (result !== null) results.push(result);
      }
    }),
  );
  return results;
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { apps: { type: 'boolean' }, before: { type: 'string' }, cwe: { type: 'string' }, out: { type: 'string' } },
  });
  const cwes = values.cwe?.split(',') ?? [...new Set(Object.values(CLASSES).flatMap((c) => c.cwes))];
  const published = values.before ? `&published=<${values.before}` : '';
  // The newest 100 reviewed npm advisories per CWE.
  const pages = await pool(cwes, 6, (cwe) => values.apps ? appAdvisories(cwe) : gh(`/advisories?ecosystem=npm&type=reviewed&cwes=${cwe.slice(4)}&per_page=100${published}`));
  const advisories = new Map<string, any>(pages.flat().map((a) => [a.ghsa_id, a]));

  const out = values.out ?? (values.apps ? 'app-cases.json' : 'cases.json');
  // Fixes already used in the other sets, some of which the rules were written against.
  const used = new Set<string>();
  if (values.apps) {
    for (const file of ['cases.json', 'dev-cases.json']) {
      const seen: BenchmarkCase[] = JSON.parse(await fs.readFile(path.join(process.cwd(), 'benchmark', file), 'utf8'));
      for (const c of seen) used.add(c.fix);
    }
  }

  let failed = 0;
  const found = await pool([...advisories.values()], 8, async (a): Promise<BenchmarkCase | null> => {
    const commits = new Set((a.references ?? []).map(String).filter((u: string) => COMMIT_URL.test(u)));
    if (commits.size !== 1) return null; // one fix commit gives an unambiguous before and after
    const [, repo, sha] = String([...commits][0]).match(COMMIT_URL)!;
    let commit;
    try {
      commit = await gh(`/repos/${repo}/commits/${sha}`);
    } catch {
      failed++; // deleted or private repository
      return null;
    }
    if (commit.parents.length !== 1 || used.has(commit.sha)) return null;
    if (values.apps && commit.files?.some((f: any) => OTHER_LANGUAGE.test(f.filename))) return null;
    const files = (commit.files ?? [])
      .filter((f: any) => f.status === 'modified' && f.patch && SOURCE.test(f.filename) && !NOT_SOURCE.test(f.filename))
      .map((f: any) => ({ path: f.filename, changed: changedRanges(f.patch) }));
    if (files.length === 0 || files.length > MAX_FILES) return null;
    return {
      id: a.ghsa_id, repo, published: a.published_at.slice(0, 10), severity: a.severity,
      cwes: a.cwes.map((c: any) => c.cwe_id), vulnerable: commit.parents[0].sha, fix: commit.sha, files,
    };
  });

  // Duplicate advisories point at the same fix. Keep the oldest.
  const unique = new Map<string, BenchmarkCase>();
  for (const c of found.sort((a, b) => a.published.localeCompare(b.published) || a.id.localeCompare(b.id))) {
    if (!unique.has(`${c.repo}@${c.fix}`)) unique.set(`${c.repo}@${c.fix}`, c);
  }
  const cases = [...unique.values()];
  await fs.writeFile(path.join(process.cwd(), 'benchmark', out), `[\n${cases.map((c) => JSON.stringify(c)).join(',\n')}\n]\n`);
  console.log(`${advisories.size} advisories, ${found.length} usable, ${cases.length} after removing duplicates, ${failed} commits unavailable`);
}

main().catch((err) => {
  console.error(`Collect failed: ${(err as Error).message}`);
  process.exit(1);
});
