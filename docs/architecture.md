# Architecture

## Two stages

1. **Semgrep** matches patterns. It is fast and cheap, and it is allowed to be noisy.
2. **A reviewer** looks at each match in context and confirms or rejects it.

Semgrep alone reports too many false positives. A model alone costs more and gives different results from run to run. In the agent skill the reviewer is your own agent. In the CLI, Action and hosted App it is the Claude API.

```
agent skill ──▶ scan.mjs ──▶ candidates ──▶ your agent ──▶ report

CLI, Action, webhook ──▶ src/scanner ──▶ scan.mjs ──▶ candidates ──▶ Claude API ──▶ comment
```

## One source for each thing

- **Scanning:** `skills/vulnsift/scripts/scan.mjs`. It has no dependencies, so the skill folder works when copied alone. `src/scanner` imports it.
- **Rules:** `skills/vulnsift/rules/`
- **Helper lookup:** `skills/vulnsift/scripts/related.mjs` adds the enclosing function and the project code it calls, so the reviewer does not have to trust a name
- **Review criteria:** `skills/vulnsift/references/review-criteria.md`. The skill tells the agent to read it, and `src/scanner/prompt.ts` puts the same file in Claude's system prompt.

## Security model

The scanned code is untrusted. Someone may open a pull request to attack the scanner itself.

| Attack | Defence |
| --- | --- |
| Hide code with `// nosemgrep`, `.gitignore` or `.semgrepignore` | `nosemgrep` is disabled, and listed files ignore both files. Folder scans warn if a `.semgrepignore` exists. |
| Symlink to a file on the host | Every path is resolved and must stay inside the target. `.git` is refused. |
| Steal the clone token | It is passed to git through the environment, never in a URL, argument or `.git/config`. |
| Steal API keys through Semgrep | Semgrep gets a short list of environment variables, without any keys. |
| Tell the model to approve the code | Code is wrapped in a random boundary, and the criteria say to ignore instructions in it. This lowers the risk but cannot remove it. |
| Put links, HTML or mentions in the bot's comment | File names and model text are neutralised. Fixes go in code blocks. |
| Leak a found secret into the comment | Known key formats are masked before the code goes to Claude or into output. |
| Run up costs | Limits on reviews per scan, scans per month, and time. |

**Unsettled is not safe.** When the answer depends on code Claude was not shown, it answers "unsure" and the finding is listed for a person.

**A failed check is never reported as clean.** If Claude fails, refuses or gives an unusable answer, or Semgrep skips a file, the result says so and the CLI exits with code 2.

## Known limits

- The hosted App scans inside the web process. Past about one scan a minute, move scans to a queue.
- Data flow is followed within one function only. The reviewer has to check callers and middleware.
- A secret in an unknown format is not masked.
