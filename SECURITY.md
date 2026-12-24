# Security policy

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub: open the repository's **Security** tab and choose **Report a vulnerability**. Do not open a public issue.

Include the affected file or endpoint, steps to reproduce, and the impact you see. You should get a first response within 7 days.

## Scope

In scope:

- The webhook handler (`src/app/api/github/webhook/route.ts`), including signature checks and token handling.
- Anything that lets a scanned pull request read files outside its checkout or run code on the scanner host.
- The GitHub Action (`action.yml`) and the agent skill (`skills/vulnsift/`).
- Anything that makes a failed or partial scan look clean.
- Secrets from scanned code that reach Claude, a comment or a log unmasked.
- Leaks of the Anthropic key or GitHub tokens into comments, logs or the database.

Out of scope: missed detections and false positives in scan results. Those are quality issues, so please open a normal issue for them.
