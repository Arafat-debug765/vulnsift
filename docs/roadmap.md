# Roadmap

VulnSift is free and open source, and stays that way. The aim is a security tool people trust because its results can be checked.

## Principles

- **Evidence first.** Publish measured results, including the bad ones. Claim only what the benchmark supports.
- **Free features stay free.** Extra material may be sold separately one day. Nothing that is free now will move behind a payment.
- **Go narrow, then wide.** Be good at a few bug types in Next.js and Express before adding languages.

## 1. Measure (now)

- [x] Benchmark on real, published vulnerabilities ([method and results](../benchmark/README.md))
- [ ] Label the 40 sampled alerts by hand
- [ ] Run the Claude review and publish how many false alarms it removes and how many real bugs it wrongly drops

Done when anyone can reproduce the numbers with one command.

## 2. Improve detection

The first baseline showed the rules find command injection and little else.

- [x] Split the cases by date. Write rules against the older ones and report results on the newer ones, so rules are not fitted to the test
- [ ] Build a second set from applications, which is what the rules are written for
- [x] First pass on SQL injection and SSRF: 0 to 4 of 44 held-out bugs. More work is needed
- [ ] Improve one class at a time, next IDOR and missing authentication
- [x] Say plainly in the README that coverage is limited

Done when at least two more classes improve on the held-out cases without a jump in false alarms.

## 3. Release v1.0.0

- [ ] Put the results near the top of the README
- [ ] Tag the release, so Action users can pin a version instead of `@main`
- [ ] List it in the Claude plugin directory and on GitHub Marketplace

## 4. Share

- [ ] Write one article: how it was measured, what worked and what failed
- [ ] Report any new bugs found in other projects privately to their maintainers first
- [ ] Answer every issue, and turn each reported false alarm into a test

## 5. Later, if people ask

- Framework rule packs (Fastify, Hono, NestJS, Supabase)
- A separate paid add-on with new material only
- The hosted GitHub App and dashboard

## Not planned

Team billing, an IDE extension, more AI providers, or more languages before the current classes work well.
