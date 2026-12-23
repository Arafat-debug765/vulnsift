# Benchmark

Measures VulnSift on real vulnerabilities that were published and fixed in open-source npm projects.

```bash
npm run benchmark                  # rules only, free, about a minute
npm run benchmark -- --estimate    # size of the paid run, without running it
npm run benchmark -- --review      # also ask Claude; needs ANTHROPIC_API_KEY and costs money
```

## Results: rules only

2026-12-23, Semgrep 1.188.0, 301 vulnerabilities. No AI review is involved in this table.

| Class | Bugs the rules point at | 95% interval |
| --- | --- | --- |
| Command injection | 24 of 62 (39%) | 28-51% |
| Code injection | 0 of 33 | 0-10% |
| SQL injection | 5 of 25 (20%) | 9-39% |
| SSRF | 3 of 37 (8%) | 3-21% |
| Open redirect | 0 of 46 | 0-8% |
| IDOR / missing authorization | 0 of 65 | 0-6% |
| Missing authentication | 0 of 38 | 0-9% |
| Permissive CORS | 1 of 5 | 4-62% |
| Hardcoded secret | 0 of 1 | too few to say |
| **All** | **33 of 301 (11%)** | 8-15% |

A bug can belong to two classes, so the rows add up to more than 301.

The rules find a useful share of command injection, a little SQL injection and SSRF, and almost nothing else in this set. The AI review can only judge what the rules find, so it cannot recover the rest.

### Did the new SQL injection and SSRF rules help?

These rules were written against `dev-cases.json`, which holds only advisories published before 2026-07-01. The fair test is the cases published from that date on:

| Class | Old rules | New rules | 95% interval, new |
| --- | --- | --- | --- |
| SQL injection | 0 of 8 | 1 of 8 | 2-47% |
| SSRF | 0 of 36 | 3 of 36 | 3-22% |

A small gain on a small sample. The cost is more to review: alerts on the 599 benchmark files rose from 246 to 301.

The split is not perfectly blind. While the benchmark was being built, the titles and a few code lines of some newer cases were seen, including two of the three SSRF bugs found here. The rules were not changed after this test was run.

```bash
npm run benchmark -- --since 2026-07-01       # the held-out cases
npm run benchmark -- --cases dev-cases.json   # the older cases
```

Write new rules against the older cases only. Rules tuned on the held-out cases would make the result meaningless.

## Method

1. `collect.ts` takes the newest 100 reviewed npm advisories for each CWE that VulnSift claims to cover. It keeps those with exactly one fix commit that changes one to six source files, and removes duplicates.
2. `run.ts` downloads the code as it was just before each fix and runs the rules on the changed files.
3. A bug counts as found only if a rule for the right class fires on a line that the fix changed.

The expected answers come from the published advisories and fixes, not from VulnSift's author or from an AI. `cases.json` holds only commit IDs and line numbers. No other project's code is stored here, and downloaded code is never executed.

### False alarms

Code after a fix is not automatically safe, because some published fixes are incomplete. So false alarms are measured on `labels.json`: up to 40 alerts from fixed code, at most two per project, picked in hash order. A person labels each one before seeing Claude's answer.

## Limits

- Most npm advisories concern libraries and frameworks. VulnSift's rules target application code such as Next.js routes, so these numbers probably understate how it does on apps. That has not been measured.
- Only files changed by the fix are scanned, and a bug can be flagged on a line the fix did not touch. Such an alert counts as a miss.
- Claude may have seen some of these advisories in training. Advisory IDs are kept out of the prompt, but the code itself can be recognisable.
- Taking the newest 100 per CWE favours recent bugs.
