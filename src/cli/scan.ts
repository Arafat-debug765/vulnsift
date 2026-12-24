#!/usr/bin/env tsx
/**
 * VulnSift CLI: Semgrep candidates, reviewed through the Claude API.
 * Exit codes: 0 = complete, 1 = failed, 2 = finished but incomplete.
 */
import 'dotenv/config';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { isIncomplete, scan } from '../scanner';
import { renderComment } from '../scanner/comment';
import type { ScanResult } from '../scanner/types';

// USD per million tokens (input, output). Update when models change.
const PRICES: Record<string, [number, number]> = {
  'claude-opus-5-5': [4, 20],
  'claude-sonnet-5-5': [2, 10],
};

const HELP = `Usage: npm run scan -- <path> [options]

  --json             Print the raw result as JSON
  --out <file>       Write the raw JSON result to a file
  --preview          Print the pull request comment
  --bench            Also show time, tokens and estimated cost
  --changed <file>   Scan only the paths listed in <file>, one per line,
                     relative to <path>
  -h, --help         Show this help

Exit codes: 0 = complete, 1 = failed, 2 = incomplete (some code was not checked)`;

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      json: { type: 'boolean' },
      out: { type: 'string' },
      preview: { type: 'boolean' },
      bench: { type: 'boolean' },
      changed: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) return console.log(HELP);
  if (positionals.length !== 1) throw new Error(`Give exactly one path.\n\n${HELP}`);
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error('ANTHROPIC_API_KEY is not set. Copy .env.example to .env and add your key.');
  }

  const target = path.resolve(positionals[0]);
  // Only line endings are trimmed: file names may contain spaces.
  const changedFiles = values.changed
    ? (await fs.readFile(values.changed, 'utf8')).split(/\r?\n/).filter(Boolean)
    : undefined;
  console.error(`Scanning ${target}...`);
  const result = await scan({ target, changedFiles });

  if (values.out) {
    await fs.writeFile(values.out, JSON.stringify(result, null, 2) + '\n');
    console.error(`Wrote ${result.findings.length} findings to ${values.out}`);
  } else if (values.json) console.log(JSON.stringify(result, null, 2));
  else if (values.preview) console.log(renderComment(result));
  else printReport(result);
  if (values.bench) printBench(result);
  if (isIncomplete(result)) process.exitCode = 2;
}

function printReport(result: ScanResult): void {
  const { stats } = result;
  console.log(`\n${stats.confirmedFindings} confirmed, ${stats.falsePositives} rejected, ${stats.unsure} unsure, ${stats.unreviewed} not reviewed\n`);
  for (const f of result.findings.filter((x) => x.confirmed || x.unsure || x.unreviewed)) {
    console.log(`[${f.unreviewed ? 'NOT REVIEWED' : f.unsure ? 'UNSURE' : f.severity.toUpperCase()}] ${f.filePath}:${f.startLine}  ${f.ruleId}`);
    console.log(`  ${f.llmExplanation}`);
    if (f.suggestedFix) console.log(`  Fix:\n${f.suggestedFix.replace(/^/gm, '    ')}`);
    console.log('');
  }
  for (const w of result.warnings ?? []) console.log(`Warning: ${w}`);
}

function printBench({ stats }: ScanResult): void {
  const { input, output } = stats.tokensUsed;
  const price = PRICES[process.env.CLAUDE_MODEL || 'claude-opus-5-5'];
  const cost = price ? `$${((input * price[0] + output * price[1]) / 1e6).toFixed(4)}` : 'unknown for this model';
  console.error(`${(stats.durationMs / 1000).toFixed(1)}s, ${input} input + ${output} output tokens, estimated cost ${cost}`);
}

main().catch((err) => {
  console.error(`Scan failed: ${(err as Error).message}`);
  process.exit(1);
});
