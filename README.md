<div align="center">

<img src="./public/favicon.svg" width="72" height="72" alt="VulnSift logo" />

# VulnSift

### Catch security bugs before they ship.

Security review for JavaScript and TypeScript. Semgrep finds the candidates, Claude rejects the false positives, and you get the real issues with a fix. Use it as an **agent skill**, a **GitHub Action** or a **CLI**.

<p>
  <img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-34D399?style=flat-square" />
  <img alt="Next.js 15" src="https://img.shields.io/badge/Next.js-15-000?style=flat-square&logo=next.js" />
  <img alt="React 19" src="https://img.shields.io/badge/React-19-22D3EE?style=flat-square&logo=react" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178C6?style=flat-square&logo=typescript&logoColor=white" />
  <img alt="Powered by Claude" src="https://img.shields.io/badge/Filtered_by-Claude-A78BFA?style=flat-square" />
  <img alt="Semgrep" src="https://img.shields.io/badge/Recall-Semgrep-1B1F23?style=flat-square" />
  <img alt="PRs welcome" src="https://img.shields.io/badge/PRs-welcome-FBBF24?style=flat-square" />
</p>

<img src="./public/og.png" width="820" alt="VulnSift — catch security bugs before they ship" />

</div>

---

## Use it as an agent skill (1 minute, no API key)

Your coding agent does the review, so there is nothing to host and no extra API cost. You need Node.js 20+ and [Semgrep](https://semgrep.dev) (`brew install semgrep` or `pipx install semgrep`).

**Claude Code**

```
/plugin marketplace add Arafat-debug765/vulnsift
/plugin install vulnsift@vulnsift
```

**Other agents that support skills**

```bash
npx skills add Arafat-debug765/vulnsift
```

Or copy the [`skills/vulnsift`](skills/vulnsift) folder into your agent's skills folder. It is self-contained.

Then ask: *"Security review my changes before I push."* The scan runs on your machine. Your agent reads the flagged code the same way it reads any other file.

---

## Why this exists

Enterprise SAST tools (Snyk, Veracode, Semgrep Pro) cost hundreds per developer per month and drown small teams in false positives. Indie hackers shipping fast on **Next.js + Supabase + Vercel** have no affordable, low-noise option — yet they're the most exposed: leaked API keys, broken auth, IDOR bugs in public APIs.

This tool fills that gap with a focused ruleset for common indie-hacker stacks, plus an LLM filter that removes the obvious false positives **before** they hit your PR.

```
Pull request  ─▶  Semgrep (recall)  ─▶  Claude (precision)  ─▶  One clean PR comment
                  10–50 candidates      drops false positives     real findings + fixes
```

Semgrep is the recall engine — fast, deterministic, finds candidates. Claude is the precision filter — kills the noise and explains what's left, in context, with a suggested fix. The combination is what makes it usable on real PRs without tuning developers out.

---

## What it catches

| Class | Example |
| --- | --- |
| 🔑 **Hardcoded secrets** | Anthropic / OpenAI / AWS / Stripe / GitHub / JWT keys, incl. `NEXT_PUBLIC_*` leaks |
| 🔒 **Missing auth checks** | API routes reading or mutating data without verifying the caller |
| 🗄️ **IDOR** | Request `id` used in a Prisma or Supabase query without an ownership check |
| 🌐 **SSRF & open redirects** | User-controlled URLs passed to `fetch` / `redirect` |
| 🐛 **SQL & command injection** | Raw queries, `eval` and `exec` built from untrusted input |
| 🍪 **Insecure config** | Wildcard CORS, disabled cookie flags, JWT `none` algorithm |

The full ruleset is in [`skills/vulnsift/rules/`](skills/vulnsift/rules/). Add your own Semgrep rules there and their findings are reviewed the same way.

Coverage is still limited. The rules alone found 16% of 340 real vulnerabilities they had not been written against. They do best on command injection, at half ([method and results](benchmark/README.md)).

It does not cover business logic, dependencies or infrastructure. A clean result is not proof that an app is secure.

---

## Use it as a GitHub Action (2 minutes, nothing to host)

1. Add your Anthropic API key as a repository secret named `ANTHROPIC_API_KEY` (Settings → Secrets and variables → Actions).
2. Add `.github/workflows/security-review.yml`:

```yaml
name: Security review
on:
  pull_request:

permissions:
  contents: read
  pull-requests: write

jobs:
  review:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v4
        with:
          persist-credentials: false
      - uses: Arafat-debug765/vulnsift@v0.2.0
        with:
          anthropic-api-key: ${{ secrets.ANTHROPIC_API_KEY }}
          # model: claude-sonnet-5-6   # half the price; accuracy not measured yet
          # max-cost-usd: "1"          # stop after this much per run
```

`@v0.2.0` pins a released version. Use `@main` to follow the latest unreleased changes, or a full commit SHA to control exactly when you update.

Every PR gets one comment listing the findings Claude confirmed. If the answer depends on code Claude could not see, the finding is listed separately for you to check. Later pushes edit that comment instead of adding new ones. If part of the scan fails, the comment says which findings were not checked; it never reports a failed scan as clean. Only the PR's changed files are scanned. PRs from forks get no secrets, so the action can't run on them. That is GitHub's rule, and it keeps your key safe.

Prefer a hosted bot with history and a dashboard? Install the GitHub App instead. See [`docs/setup.md`](docs/setup.md).

---

## Use it as a CLI (5 minutes)

**Prerequisites:** Node.js ≥ 20 · [Semgrep](https://semgrep.dev) (`pipx install semgrep`) · an [Anthropic API key](https://console.anthropic.com).

```bash
# 1. Install deps
npm install

# 2. Configure
cp .env.example .env
#    → paste your ANTHROPIC_API_KEY

# 3. Scan any local repo
npm run scan -- ./path/to/some/repo

# 4. See the cost / token breakdown
npm run scan -- ./path/to/some/repo --bench

# 5. Preview the PR comment it would post
npm run scan -- ./path/to/some/repo --preview
```

Exit code 2 means the scan finished but some code was not checked. The CLI needs neither GitHub nor a database.

### Run the web app

```bash
npm run dev            # marketing site + local review tool at http://localhost:3000
npm run build && npm start   # production build
```

---

## Cost per scan

**Free:** the [agent skill](#use-it-as-an-agent-skill-1-minute-no-api-key) uses your own coding agent and needs no API key.

With the Claude API you pay per candidate, not per line of code. One benchmark run cost about **$0.025 per candidate** on the default model (74 candidates, $1.80).

| Model | Price per million tokens, input / output | Accuracy here |
| --- | --- | --- |
| `claude-opus-5-5` (default) | $4 / $20 | [33 of 39 known bugs kept, but most prompts held advisory IDs](benchmark/README.md) |
| `claude-sonnet-5-6` | $2 / $10 | Not measured |
| `claude-haiku-5-5` | $0.10 / $0.50 | Not measured |

Three things keep the bill down:

- Code that did not change since the last push is not paid for again. The Action does this by itself. For the CLI, set `VULNSIFT_CACHE=<file>`.
- The shared instructions are cached at Anthropic, so only the first review in a scan pays full price for them.
- `max-reviews` and `max-cost-usd` in the Action (`VULNSIFT_MAX_REVIEWS` and `VULNSIFT_MAX_COST_USD` elsewhere) stop a scan early. Up to four reviews already running can go over the cost limit. Whatever was left out is listed as not reviewed.

---

## Project layout

```
skills/vulnsift/           # The agent skill, self-contained
  SKILL.md                 # How the agent scans, judges and reports
  scripts/scan.mjs         # Scan engine, also used by the CLI, Action and bot
  scripts/related.mjs      # Finds the helper code a finding relies on
  scripts/redact.mjs       # Masks secrets before code is shown to anyone
  rules/                   # Semgrep rules
  routes/                  # Patterns that list request handlers, for access reviews
  references/              # Review criteria, also used as Claude's prompt
.claude-plugin/            # Claude Code plugin and marketplace manifests
action.yml                 # GitHub Action
src/
  scanner/                 # Engine + Claude API review, and the PR comment
  cli/                     # npm run scan
  server/                  # GitHub App client, database, review-tool storage
  app/                     # Website, webhook and local review tool (Next.js)
  components/
tests/                     # npm test
```

Full details in [`docs/architecture.md`](docs/architecture.md) · setup in [`docs/setup.md`](docs/setup.md) · plan in [`docs/roadmap.md`](docs/roadmap.md).

---

## Tech & production notes

- **Next.js 15 / React 19 / TypeScript (strict)** with a hand-built, zero-dependency animated UI — no heavy 3D libraries, tiny bundle (~110 kB First Load JS).
- **Security headers** (CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, referrer policy) applied to every route.
- **Accessible by default** — visible focus rings, skip link, semantic SVG icons (no emoji in the UI), and full `prefers-reduced-motion` support.
- **SEO ready** — Open Graph + Twitter cards, JSON-LD, sitemap, and web manifest generated automatically.

---

## Contributing

Issues and PRs welcome. The most valuable contributions:

1. **New Semgrep rules** for common indie-hacker bug patterns ([`skills/vulnsift/rules/`](skills/vulnsift/rules/)).
2. **Better review criteria** ([`review-criteria.md`](skills/vulnsift/references/review-criteria.md)) that cut false positives without missing real bugs — measure in `scan-results/` with the built-in review tool.
3. **Framework adapters** — Express, Fastify, Hono detection patterns for the auth ruleset.

Before opening a PR, run `npm run lint && npm run typecheck && npm test && npm run build` (CI runs the same). Report security issues privately, as described in [SECURITY.md](SECURITY.md).

---

## License

[MIT](LICENSE) — free to use, modify, and ship.
