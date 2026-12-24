# Host the GitHub App

Most people do not need this. The [agent skill](../README.md#use-it-as-an-agent-skill-1-minute-no-api-key) and the [GitHub Action](../README.md#use-it-as-a-github-action-2-minutes-nothing-to-host) need no hosting. Host the App to offer VulnSift to other people as a bot and keep the scan history.

## Where to host it

The webhook starts the `semgrep` and `git` programs, so it needs a server or container that has both, plus Node.js 20+. **Vercel functions have neither, so the webhook cannot run there.** The website alone runs fine on Vercel.

Put a request size and rate limit on `/api/github/webhook` in your proxy. The app checks the signature, but only after it has read the request.

## 1. Database

Create a Postgres database, for example on [Neon](https://neon.tech). Set `DATABASE_URL` in `.env`, then run:

```bash
npm run db:push
npm run db:generate
```

Upgrading from an earlier version? `db:push` adds a unique rule on scans. It stops with an error if one commit already has several rows in `Scan`, so remove the extra ones first.

## 2. GitHub App

Create an App at <https://github.com/settings/apps/new>:

- **Webhook URL:** `https://<your-host>/api/github/webhook`
- **Webhook secret:** the output of `openssl rand -hex 32`
- **Permissions:** Contents: read. Pull requests: read and write. Nothing else.
- **Events:** Pull request

Generate a private key on the App's page. Keep the `.pem` file out of the repository.

## 3. Environment

```bash
ANTHROPIC_API_KEY=
DATABASE_URL=
GITHUB_APP_ID=
GITHUB_APP_WEBHOOK_SECRET=
GITHUB_APP_PRIVATE_KEY=     # the .pem contents, with newlines written as \n
FREE_TIER_SCANS_PER_MONTH=50
```

Every scan spends your Anthropic credit, and anyone can install a public App. `FREE_TIER_SCANS_PER_MONTH` limits each free installation. `VULNSIFT_MAX_REVIEWS` and `VULNSIFT_MAX_COST_USD` limit each scan. Also set a spend limit in the Anthropic console.

Keep `REVIEW_TOOL_ENABLED` empty. The review tool has no login.

## 4. Run

```bash
npm ci
npm run build
npm start
```

Install the App on a test repository and open a pull request that adds this file:

```js
app.get('/ping', (req, res) => exec('ping -c 1 ' + req.query.host));
```

A comment should appear within a minute or two.

## Local development

GitHub cannot reach `localhost`. Forward the webhook with [smee.io](https://smee.io):

```bash
npx smee-client --url https://smee.io/<channel> --target http://localhost:3000/api/github/webhook
```

## Problems

- **Webhook returns 401:** the secret in `.env` differs from the one in the App settings.
- **Webhook returns 503:** `GITHUB_APP_WEBHOOK_SECRET` is not set.
- **No comment:** check the server log. The repository may not be registered, or the monthly limit is reached.
- **Comment says "Incomplete scan":** Claude or Semgrep could not check the listed code. Check the API key and credit, then push again.
