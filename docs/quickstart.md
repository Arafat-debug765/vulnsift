# CLI quickstart

You need Node.js 20+, [Semgrep](https://semgrep.dev) and an [Anthropic API key](https://console.anthropic.com/settings/keys). To use VulnSift without an API key, install the [agent skill](../README.md#use-it-as-an-agent-skill-1-minute-no-api-key) instead.

```bash
npm install
cp .env.example .env      # then set ANTHROPIC_API_KEY
npm run scan -- /path/to/repo
```

| Option | Effect |
| --- | --- |
| `--preview` | Print the pull request comment |
| `--json` | Print the raw result |
| `--out <file>` | Save the raw result, for example for the [review tool](review-tool.md) |
| `--bench` | Also show time, tokens and estimated cost |
| `--changed <file>` | Scan only the paths listed in a file |

Exit codes: 0 = complete, 1 = failed, 2 = finished, but some code was not checked.

If the results are noisy, edit [`review-criteria.md`](../skills/vulnsift/references/review-criteria.md). If real issues are missed, add a rule in [`skills/vulnsift/rules/`](../skills/vulnsift/rules/) and a matching line in `tests/fixtures/`.
