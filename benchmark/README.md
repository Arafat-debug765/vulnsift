# Benchmark

Measures VulnSift on real vulnerabilities that were published and fixed in open-source npm projects.

```bash
npm run benchmark                  # rules only, free, about a minute
npm run benchmark -- --estimate    # size of the paid run, without running it
npm run benchmark -- --review      # also ask Claude; needs ANTHROPIC_API_KEY and costs money
```

## Results: rules only

2026-12-23, Semgrep 1.188.0. No AI review is involved in this table. It covers 340 vulnerabilities published from 2026-07-01 on, which were kept aside while the rules were written: 154 from npm packages and 186 found mostly in applications.

| Class | Original rules | Current rules | 95% interval, current |
| --- | --- | --- | --- |
| Command injection | 17 of 42 | 21 of 42 (50%) | 36-64% |
| Code injection | 1 of 43 | 1 of 43 (2%) | 0-12% |
| SQL injection | 2 of 19 | 4 of 19 (21%) | 9-43% |
| SSRF | 4 of 75 | 15 of 75 (20%) | 13-30% |
| Open redirect | 1 of 20 | 2 of 20 (10%) | 3-30% |
| IDOR / missing authorization | 2 of 109 | 5 of 109 (5%) | 2-10% |
| Missing authentication | 2 of 33 | 5 of 33 (15%) | 7-31% |
| Permissive CORS | 1 of 4 | 1 of 4 | 5-70% |
| **All** | **30 of 340 (9%)** | **54 of 340 (16%)** | 12-20% |

A bug can belong to two classes, so the rows add up to more than 340.

The rules find half of the command injection, some SQL injection, SSRF and missing authentication, and little else. The AI review can only judge what the rules find, so it cannot recover the rest.

### What the gain costs

- **More to review.** Alerts on the 757 files rose from 228 to 531. All 40 alerts in a sample from fixed code are marked as false alarms, but it is not certain who decided those labels (see "False alarms"), so they do not show how much of the extra is noise.
- **Some hits are easy.** The two missing-auth rules flag a whole route handler, so any fix inside it counts as a hit. Without those two rules the result is 45 of 340, up from 27.
- **Small samples.** Most of the differences per class are a few bugs.

### How the test was kept fair

Rules were written against older cases only: `dev-cases.json` (260 npm cases) and the 35 cases in `app-cases.json` published before 2026-07-01. On those 295 the current rules find 65 (22%). The gap to 16% shows that part of the practice gain does not carry over.

The split is not perfectly blind. While the benchmark was being built, the titles and a few code lines of some newer cases were seen, mostly SQL injection and SSRF. The newer npm cases were also scored once before, after the first SQL injection and SSRF change. After the final test, two kinds of clear false alarm were removed (`axios.debug()` calls and handlers that only answer 405), found in the practice cases. Scoring again gave the same result.

A slow or busy computer can make Semgrep give up on a large file. Repeated runs of the current rules gave 54 or 55.

```bash
npm run benchmark -- --since 2026-07-01                          # unseen npm cases
npm run benchmark -- --cases app-cases.json --since 2026-07-01   # unseen application cases
npm run benchmark -- --cases dev-cases.json                      # practice cases
```

Without `--since`, the result includes older cases that the rules were written against, so it looks better than it should.

Write new rules against the older cases only. Rules tuned on the newer cases would make the result meaningless.

### The application cases

`app-cases.json` holds 221 fixed vulnerabilities from 179 projects, published from 2025-03-20 to 2026-12-23. These are advisories GitHub has not matched to a package, which leaves mostly applications but also some libraries. Fixes that also touch another language are skipped, and so are fixes used in the other two sets.

### Access bugs need a reader

Missing ownership checks have no fixed pattern, so rules find few of them. `scan.mjs --routes` lists every request handler, and the skill tells the agent to go through that list. Of the 142 unseen access bugs, 36 (25%) are inside a handler on the list. That is how many an agent would be pointed at, not how many it would catch, which has not been measured.

### What the reviewer sees

The reviewer now gets the whole function around a match, the code of the project helpers it calls, and the names of helpers that were not found. It can also answer "unsure", which is reported to a person instead of being dropped. Whether this beats the earlier, narrower context has not been measured, because the paid run was done once, with the new context only. The design follows published results:

- [Liu et al., 2026](https://arxiv.org/abs/2612.00086): when a fake sanitizer sat in a file the model could not see, it kept 36-74% of true alerts instead of 93-97%. Showing the code fixed this.
- [Yang et al., 2026](https://arxiv.org/abs/2611.27270): list every endpoint, and never clear one on the word of the model alone.
- [Semgrep, 2025](https://semgrep.dev/blog/2025/can-llms-detect-idors-understanding-the-boundaries-of-ai-reasoning): Claude Code was right on 68% of reported access bugs with no check at all, and on none where the check was in middleware or spread over several files.

## Results: with the Claude review

2026-12-24, Claude Opus 5.5, one run. The rules raised 74 alerts on 39 of the 186 unseen application bugs. Claude reviewed all 74.

| Bugs the rules had found | Count | 95% interval |
| --- | --- | --- |
| Reported as real | 33 of 39 (85%) | 70-93% |
| Marked unsure, so a person is asked | 3 of 39 (8%) | 3-20% |
| Rejected | 3 of 39 (8%) | 3-20% |

Rules and review together report 33 of 186 bugs (18%).

**Warning, 2026-12-28: these prompts held advisory IDs.** The benchmark keeps each case in a folder named after its advisory, and that name was part of every helper's path in the prompt. Rebuilding the prompts with the code of that day shows the ID in 66 of the 74, on 35 of the 39 bugs. A model could take an advisory ID as a sign that the code is vulnerable, or recognise the advisory. So 33 of 39 may be too high, and it does not show how the review does on code without an ID. The IDs are now removed, and the run has not been repeated.

- **This does not measure false alarms.** Every alert sent was on a known bug, so a reviewer that always answered "real" would score 100%. Measuring false alarms needs labels made independently by people, which do not exist yet.
- The three rejected bugs are rated low, low and medium. Claude argued that two need no untrusted input (a build script and a command-line argument) and that the third exposes no private data.
- All three unsure answers depended on callers or on where a router is mounted. Only files changed by the fix are downloaded here, so a real project would often have that code.
- The run used 183,030 input and 55,088 output tokens, about $1.80.

Every verdict and its reason is in `review-results.json`. The run was made before comments were removed from the code Claude sees, and has not been repeated.

### Cost

A review sends about 1,500 tokens of shared instructions. Caching them would have cut the run above by about a fifth, by calculation. Removing comments makes the code part of a prompt 5% shorter on the practice cases.

### Comments

Research disagrees on how much comments matter. [Thornton, 2026](https://arxiv.org/abs/2602.16741) found no significant effect from fixed misleading comments, and that removing comments made weaker models worse. [ALIBI, 2026](https://arxiv.org/abs/2607.24964) kept rewriting the comments until they worked and beat four detectors more than 90% of the time. Prompt rules helped little against it, while removing comments helped a lot. A pull request author can do the same, so comments are removed.

## Method

1. `collect.ts` takes the newest 100 reviewed npm advisories for each CWE that VulnSift claims to cover. It keeps those with exactly one fix commit that changes one to six source files, and removes duplicates.
2. `run.ts` downloads the code as it was just before each fix and runs the rules on the changed files.
3. A bug counts as found only if a rule for the right class fires on a line that the fix changed.

The expected answers come from the published advisories and fixes, not from VulnSift's author or from an AI. `cases.json` holds only commit IDs and line numbers. No other project's code is stored here, and downloaded code is never executed.

### False alarms

Code after a fix is not automatically safe, because some published fixes are incomplete. So false alarms are measured on `labels.json`: up to 40 alerts from fixed code, at most two per project, picked in hash order. The plan is for people to label each one before seeing Claude's answer. That has not been done.

**Correction, 2026-12-28:** an earlier version of this page said a person labelled these 40 alerts before seeing Claude's answer. That cannot be confirmed: Claude helped write them, and there is no record of who made each decision. Do not count them as human labels, and do not use them to score a Claude review.

All 40 are marked as false alarms, ten of them borderline. The reasons are in `labels.json`. They will be replaced by labels that people make independently.

## Limits

- Most npm advisories concern libraries and frameworks, while the rules target application code. That is why the application cases were added.
- Only files changed by the fix are scanned, and a bug can be flagged on a line the fix did not touch. Such an alert counts as a miss.
- Claude may have seen some of these advisories in training. Advisory IDs are now kept out of the prompt (they were not in the 2026-12-24 run), but the code itself can be recognisable.
- Taking the newest 100 per CWE favours recent bugs.
