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
- **Secret masking:** `skills/vulnsift/scripts/redact.mjs`, used on code before it is shown and on Claude's reply
- **Review criteria:** `skills/vulnsift/references/review-criteria.md`. The skill tells the agent to read it, and `src/scanner/prompt.ts` puts the same file in Claude's system prompt.

## Security model

The scanned code is untrusted. Someone may open a pull request to attack the scanner itself.

| Attack | Defence |
| --- | --- |
| Hide code with `// nosemgrep`, `.gitignore` or `.semgrepignore` | `nosemgrep` is disabled, and listed files ignore both files. Folder scans warn if a `.semgrepignore` exists. |
| Symlink to a file on the host | Every path is resolved and must stay inside the target. `.git` is refused. |
| Steal the clone token | It is passed to git through the environment, never in a URL, argument or `.git/config`. |
| Steal API keys through Semgrep | Semgrep gets a short list of environment variables, without any keys. |
| Tell the model to approve the code | Code is wrapped in a random boundary, and the criteria say to ignore instructions in it. Claude has no tools, so the worst result is a wrong verdict. This lowers the risk but cannot remove it. |
| Talk the model out of a finding with a comment ("validated upstream") | Comments are removed from JavaScript and TypeScript with a real parser before the review. Text in strings and names can still mislead. |
| Plant a "false alarm" in the CI cache | Each saved verdict is signed with the API key and tied to the exact code, model and criteria. |
| Put links, HTML or mentions in the bot's comment | File names and model text are neutralised. Fixes go in code blocks. |
| Leak a found secret into the comment | Known key formats, values with secret-like names and random-looking strings are masked before the code goes to Claude, and again in its reply. |
| Hide text or run terminal and CI commands through names or model text | Control and invisible characters are removed, and names and explanations stay on one line. |
| Stall the scan with a file written to be slow | Masking takes time in proportion to file size. File size, helper lookup and the number of detailed candidates are limited. |
| Swap a package the scan installs | npm packages, Semgrep and all its dependencies are locked by hash. Actions are pinned to commits. |
| Run up costs | Limits on reviews and USD per scan, scans per month, attempts per commit, and time. |

**Unsettled is not safe.** When the answer depends on code Claude was not shown, it answers "unsure" and the finding is listed for a person.

**A failed check is never reported as clean.** If Claude fails, refuses or gives an unusable answer, or Semgrep skips a file, the result says so and the CLI exits with code 2.

## Known limits

- The hosted App scans inside the web process. Past about one scan a minute, move scans to a queue.
- Data flow is followed within one function only. The reviewer has to check callers and middleware.
- Masking uses patterns. A short secret under an ordinary name is not masked.
- With the agent skill, your agent opens files itself, so it sees comments and unmasked secrets.
