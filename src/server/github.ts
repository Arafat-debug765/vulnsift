import { App } from '@octokit/app';
import { Octokit } from '@octokit/rest';
import { COMMENT_MARKER, renderComment } from '@/scanner/comment';
import type { ScanResult } from '@/scanner/types';

let app: App | undefined;

function getApp(): App {
  if (app) return app;
  const appId = process.env.GITHUB_APP_ID;
  const privateKey = process.env.GITHUB_APP_PRIVATE_KEY?.replace(/\\n/g, '\n');
  if (!appId || !privateKey) {
    throw new Error('GITHUB_APP_ID and GITHUB_APP_PRIVATE_KEY must be set to use the GitHub App.');
  }
  // @octokit/app defaults to a client without REST methods or paginate.
  return (app = new App({ appId, privateKey, Octokit: Octokit as any }));
}

export async function getInstallationOctokit(installationId: number): Promise<Octokit> {
  return (await getApp().getInstallationOctokit(installationId)) as unknown as Octokit;
}

/** A token that can only read this one repository. It is handed to git. */
export async function getInstallationToken(installationId: number, repositoryId: number): Promise<string> {
  const octokit = await getInstallationOctokit(installationId);
  const auth = (await octokit.auth({
    type: 'installation', repositoryIds: [repositoryId], permissions: { contents: 'read' },
  })) as { token: string };
  return auth.token;
}

/** Post the result, or edit this bot's earlier comment on the same PR. */
export async function postScanComment(args: {
  installationId: number;
  owner: string;
  repo: string;
  prNumber: number;
  result: ScanResult;
}): Promise<void> {
  const octokit = await getInstallationOctokit(args.installationId);
  const target = { owner: args.owner, repo: args.repo };
  const body = renderComment(args.result);
  const comments = await octokit.paginate(octokit.issues.listComments, {
    ...target, issue_number: args.prNumber, per_page: 100,
  });
  // Check the author too, so a person quoting the marker isn't overwritten.
  const existing = comments.find((c) => c.user?.type === 'Bot' && c.body?.startsWith(COMMENT_MARKER));
  if (existing) await octokit.issues.updateComment({ ...target, comment_id: existing.id, body });
  else await octokit.issues.createComment({ ...target, issue_number: args.prNumber, body });
}
