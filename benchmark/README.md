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
| SQL injection | 2 of 25 (8%) | 2-25% |
| SSRF | 0 of 37 | 0-9% |
| Open redirect | 0 of 46 | 0-8% |
| IDOR / missing authorization | 0 of 65 | 0-6% |
| Missing authentication | 0 of 38 | 0-9% |
| Permissive CORS | 1 of 5 | 4-62% |
| Hardcoded secret | 0 of 1 | too few to say |
| **All** | **27 of 301 (9%)** | 6-13% |

A bug can belong to two classes, so the rows add up to more than 301.

The rules find a useful share of command injection and very little else in this set. The AI review can only judge what the rules find, so it cannot recover the rest.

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
