import { oneLine, plain } from './text';
import type { ReviewedFinding, ScanResult } from './types';

/** Lets the bot find and update its own comment instead of adding new ones. */
export const COMMENT_MARKER = '<!-- vulnsift -->';

const MAX_COMMENT_CHARS = 60_000; // GitHub rejects bodies over 65,536
const SEVERITIES = ['critical', 'high', 'medium', 'low', 'info'] as const;
const EMOJI = { critical: '🚨', high: '⚠️', medium: '🔶', low: '🔹', info: 'ℹ️' } as const;

/**
 * File names and Claude's text can be steered by whoever wrote the PR, so they
 * must not become HTML, links, images or @mentions in a comment posted by a
 * trusted bot. A zero-width space breaks each trigger and shows unchanged.
 */
export function safeText(text: string, max = 1500): string {
  const flat = oneLine(text);
  const cut = flat.length > max ? `${flat.slice(0, max)}…` : flat;
  return cut.replace(/[<@&#]|!(?=\[)|\](?=[([:])|:(?=\/\/)|www(?=\.)/gi, '$&\u200b');
}

/** Put code in a fence longer than any backtick run inside it. */
function codeBlock(code: string, max = 4000): string {
  const body = plain(code).trim().replace(/^```[\w-]*\n([\s\S]*?)\n?```$/, '$1').slice(0, max);
  const longest = Math.max(2, ...(body.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longest + 1);
  return `${fence}\n${body}\n${fence}`;
}

function count(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? '' : 's'}`;
}

function renderFinding(f: ReviewedFinding): string {
  const fix = f.suggestedFix ? `\n\n**Suggested fix:**\n\n${codeBlock(f.suggestedFix)}` : '';
  return `<details>
<summary>${EMOJI[f.severity]} <strong>${f.severity.toUpperCase()}</strong> · ${safeText(f.category)} · ${safeText(f.filePath, 300)}:${f.startLine}</summary>

${safeText(f.llmExplanation)}${fix}

<sub>Rule: ${safeText(f.ruleId)} · Confidence: ${f.confidence}</sub>
</details>`;
}

/** What the scan could not check. Never let a partial scan read as a clean one. */
function renderGaps(result: ScanResult): string {
  const pending = result.findings.filter((f) => f.unreviewed);
  const lines = [
    ...(result.warnings ?? []).map((w) => `- ${safeText(w, 400)}`),
    ...pending.slice(0, 20).map((f) => `- ${safeText(f.filePath, 300)}:${f.startLine} (${safeText(f.ruleId)}): ${safeText(f.llmExplanation, 200)}`),
  ];
  if (pending.length > 20) lines.push(`- …and ${pending.length - 20} more not reviewed`);
  return lines.length ? `\n\n**⚠️ Incomplete scan. Check these by hand:**\n\n${lines.slice(0, 40).join('\n')}` : '';
}

/** The answer depends on code Claude could not see, so a person decides. */
function renderUnsure(result: ScanResult): string {
  const unsure = result.findings.filter((f) => f.unsure);
  const lines = unsure.slice(0, 10).map((f) => `- ${safeText(f.filePath, 300)}:${f.startLine} (${safeText(f.ruleId)}): ${safeText(f.llmExplanation, 300)}`);
  if (unsure.length > 10) lines.push(`- …and ${unsure.length - 10} more`);
  return lines.length ? `\n\n**Not settled by the code shown. Please check:**\n\n${lines.join('\n')}` : '';
}

/** Render a scan as one PR comment. */
export function renderComment(result: ScanResult): string {
  const { stats } = result;
  const incomplete = renderGaps(result);
  const gaps = renderUnsure(result) + incomplete;
  const findings = SEVERITIES.flatMap((s) => result.findings.filter((f) => f.confirmed && f.severity === s));

  if (findings.length === 0) {
    const title = incomplete ? 'Security review: incomplete' : 'Security review';
    return `${COMMENT_MARKER}
### 🛡️ ${title}

No confirmed issues in ${count(stats.semgrepFindings, 'candidate')} (${Math.round(stats.durationMs / 1000)}s).${gaps}

<sub>Powered by VulnSift</sub>`;
  }

  const sections: string[] = [];
  let size = gaps.length;
  for (const f of findings) {
    const section = renderFinding(f);
    if (size + section.length > MAX_COMMENT_CHARS) break;
    size += section.length;
    sections.push(section);
  }
  const hidden = findings.length - sections.length;
  const more = hidden ? `\n\n**${count(hidden, 'more issue')} not shown: this comment is full.**` : '';
  return `${COMMENT_MARKER}
### 🛡️ Security review: ${count(findings.length, 'issue')} found

${sections.join('\n\n')}${more}${gaps}

---
<sub>Checked ${count(stats.semgrepFindings, 'candidate')}, rejected ${count(stats.falsePositives, 'likely false positive')}. Powered by VulnSift.</sub>`;
}
