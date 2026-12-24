#!/usr/bin/env node
/**
 * VulnSift candidate scanner. No npm dependencies: needs Node 20+ and semgrep.
 *
 * Runs the bundled Semgrep rules and prints JSON candidates with their code.
 * Candidates are leads, not verdicts: the reviewer (an agent following
 * SKILL.md, or src/scanner/claude.ts in the hosted app) decides which are real.
 *
 * Scanned code is untrusted. It must not be able to hide itself from the
 * scan, make us read files outside the target, or see our environment.
 */
import { execFile, spawn } from 'node:child_process';
import { realpathSync, promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { relatedCode } from './related.mjs';

const CONTEXT_LINES = 8;
const FILES_PER_RUN = 500; // keeps argv under the OS limit
const MAX_FILE_BYTES = 5_000_000;
const SEMGREP_TIMEOUT_MS = 10 * 60_000;

/** @typedef {'critical'|'high'|'medium'|'low'|'info'} Severity */
/**
 * @typedef {object} Candidate
 * @property {string} ruleId
 * @property {string} category
 * @property {Severity} severity
 * @property {string} message
 * @property {string} file       Path relative to the target.
 * @property {number} startLine
 * @property {number} endLine
 * @property {string} code       The flagged lines, secrets masked.
 * @property {string} context    Flagged lines plus surroundings, secrets masked.
 * @property {string} scope      The whole function around the match, secrets masked.
 * @property {import('./related.mjs').Helper[]} related  Project code the function relies on.
 * @property {string[]} unseen   Project helpers it uses whose code is not in `related`.
 */

/**
 * Resolve `candidate` to a regular file inside `root`, or null. realpath
 * follows links, so `config.js -> /proc/self/environ` is caught. `.git` is
 * refused because its config can hold the clone token.
 * @param {string} root
 * @param {string} candidate
 * @returns {Promise<string | null>}
 */
export async function resolveInsideRoot(root, candidate) {
  try {
    const realRoot = await fs.realpath(root);
    const realPath = await fs.realpath(path.resolve(realRoot, candidate));
    const rel = path.relative(realRoot, realPath);
    if (rel === '' || rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) return null;
    if (rel.split(path.sep).some((part) => part.toLowerCase() === '.git')) return null;
    return (await fs.stat(realPath)).isFile() ? realPath : null;
  } catch {
    return null; // missing, unreadable or dangling link
  }
}

/** @type {Array<[RegExp, string]>} */
const SECRET_PATTERNS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, '-----BEGIN PRIVATE KEY-----[redacted]'],
  [/\b(sk-ant-|sk-proj-|sk-|github_pat_|gh[pousr]_|[sr]k_live_|whsec_|xox[abprs]-|AKIA|AIza)[A-Za-z0-9_-]{12,}/g, '$1[redacted]'],
  [/(:\/\/[^:\s"'`@/]+:)[^@\s"'`]+@/g, '$1[redacted]@'],
  [/\b(\w*(?:secret|passw(?:or)?d|token|api_?key)\w*["']?\s*[:=]\s*["'`])[^"'`\s]{8,}/gi, '$1[redacted]'],
];

/**
 * Mask secret values so they are not copied into prompts, logs or comments.
 * @param {string} text
 */
export function redactSecrets(text) {
  return SECRET_PATTERNS.reduce((t, [re, to]) => t.replace(re, to), text);
}

/**
 * Mask a whole file at once, so a key spanning several lines is masked in full.
 * @param {string} text
 */
function maskedLines(text) {
  const lines = text.split('\n');
  const masked = redactSecrets(text).split('\n');
  return masked.length === lines.length ? masked : lines.map(redactSecrets);
}

/** Semgrep gets only what it needs, never API keys or tokens. */
function childEnv() {
  /** @type {Record<string, string>} */
  const env = { SEMGREP_SEND_METRICS: 'off', SEMGREP_ENABLE_VERSION_CHECK: '0' };
  for (const key of ['PATH', 'HOME', 'LANG', 'LC_ALL', 'TMPDIR', 'TEMP', 'TMP', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'SYSTEMROOT', 'PATHEXT', 'SSL_CERT_FILE']) {
    const value = process.env[key];
    if (value !== undefined) env[key] = value;
  }
  return env;
}

/**
 * @param {string[]} args
 * @param {string} cwd
 * @returns {Promise<any>}
 */
function semgrepJson(args, cwd) {
  return new Promise((resolve, reject) => {
    const proc = spawn('semgrep', args, {
      cwd,
      env: /** @type {any} */ (childEnv()),
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: SEMGREP_TIMEOUT_MS,
    });
    /** @type {Buffer[]} */ const out = [];
    /** @type {Buffer[]} */ const err = [];
    proc.stdout.on('data', (c) => out.push(c));
    proc.stderr.on('data', (c) => err.push(c));
    proc.on('error', (e) => {
      const missing = /** @type {NodeJS.ErrnoException} */ (e).code === 'ENOENT';
      reject(missing ? new Error('Semgrep is not installed. Run `brew install semgrep`, `uv tool install semgrep` or `pipx install semgrep`.') : e);
    });
    proc.on('close', (code, signal) => {
      if (signal) return reject(new Error(`Semgrep was stopped (${signal}); the scan is incomplete.`));
      // 0 = clean, 1 = findings, anything else = failure.
      if (code !== 0 && code !== 1) {
        // With --quiet the reason is in the JSON on stdout, not on stderr.
        const detail = Buffer.concat([...err, ...out]).toString('utf8').slice(0, 2000);
        return reject(new Error(`Semgrep exited with code ${code}.\n${detail}`));
      }
      try {
        resolve(JSON.parse(Buffer.concat(out).toString('utf8')));
      } catch {
        reject(new Error('Semgrep did not return valid JSON.'));
      }
    });
  });
}

/** @param {string} s @returns {Severity} */
function mapSeverity(s) {
  const level = String(s).toUpperCase();
  if (level === 'ERROR' || level === 'CRITICAL') return 'critical';
  if (level === 'WARNING' || level === 'HIGH') return 'high';
  if (level === 'MEDIUM') return 'medium';
  return level === 'INFO' ? 'info' : 'low';
}

const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low', 'info'];

/**
 * Run the rules and return candidates, most severe first.
 *
 * `files` limits the scan. An empty list means "nothing to scan", never
 * "scan everything". `warnings` is non-empty when coverage was incomplete.
 * @param {{ target: string, files?: string[], rulesDir: string }} args
 * @returns {Promise<{ candidates: Candidate[], filesScanned: number, warnings: string[] }>}
 */
export async function collectCandidates({ target, files, rulesDir }) {
  await fs.access(rulesDir).catch(() => {
    throw new Error(`Rules directory not found: ${rulesDir}`);
  });
  const root = await fs.realpath(target);
  const isFile = (await fs.stat(root)).isFile();
  const base = isFile ? path.dirname(root) : root;
  /** @type {string[]} */ const warnings = [];

  /** @type {string[] | undefined} */ let resolved;
  if (isFile) resolved = [root];
  else if (files) {
    const real = await Promise.all(files.map((f) => resolveInsideRoot(root, f)));
    resolved = [...new Set(real.filter((f) => f !== null))];
    const dropped = real.filter((f) => f === null).length;
    if (dropped) warnings.push(`${dropped} listed file(s) were not scanned: missing, or resolving outside the target.`);
    if (resolved.length === 0) return { candidates: [], filesScanned: 0, warnings };
  } else if (await fs.access(path.join(root, '.semgrepignore')).then(() => true, () => false)) {
    warnings.push('This project has a .semgrepignore, so files it lists were not scanned.');
  }

  const flags = [
    'scan', '--config', path.resolve(rulesDir), '--json', '--quiet',
    '--metrics=off', '--disable-version-check',
    '--disable-nosem', // a `// nosemgrep` comment must not silence a finding
    '--timeout', '30', '--max-target-bytes', String(MAX_FILE_BYTES),
  ];
  // Explicit lists ignore .gitignore, or a PR could hide a file by listing it there.
  if (resolved) flags.push('--no-git-ignore');

  /** @type {string[][]} */ const batches = [];
  if (resolved) for (let i = 0; i < resolved.length; i += FILES_PER_RUN) batches.push(resolved.slice(i, i + FILES_PER_RUN));
  else batches.push([root]);

  /** @type {any[]} */ const results = [];
  /** @type {Set<string>} */ const scanned = new Set();
  for (const batch of batches) {
    const out = await semgrepJson([...flags, '--', ...batch], base);
    results.push(...out.results);
    for (const p of out.paths?.scanned ?? []) scanned.add(path.resolve(base, p));
    for (const e of out.errors ?? []) {
      const where = e.path ? path.relative(base, path.resolve(base, e.path)) : 'unknown file';
      const type = Array.isArray(e.type) ? e.type[0] : e.type;
      warnings.push(`Semgrep could not fully analyse ${where} (${type ?? 'error'}).`);
    }
  }
  const missed = (resolved ?? []).filter((f) => !scanned.has(f));
  if (missed.length) {
    const shown = missed.slice(0, 5).map((f) => path.relative(base, f)).join(', ');
    warnings.push(`${missed.length} file(s) were skipped by Semgrep: ${shown}${missed.length > 5 ? ', …' : ''}`);
  }

  /** @type {Map<string, Promise<string[]>>} */ const sources = new Map();
  const read = (/** @type {string} */ file) => {
    const lines = sources.get(file) ?? fs.readFile(file, 'utf8').then(maskedLines);
    sources.set(file, lines);
    return lines;
  };
  /** @type {Map<string, Candidate>} */ const candidates = new Map();
  for (const r of results) {
    const full = await resolveInsideRoot(base, path.resolve(base, r.path));
    if (!full) continue;
    // Semgrep's own `extra.lines` is "requires login" when logged out, so read the file.
    const source = await read(full);
    const [start, end] = [r.start.line, r.end.line];
    const ruleId = String(r.check_id).split('.').pop() ?? '';
    const file = path.relative(base, full);
    const category = r.extra.metadata?.category ?? 'other';
    const access = category === 'auth' || category === 'idor';
    candidates.set(`${ruleId}:${file}:${start}`, {
      ruleId,
      category,
      severity: mapSeverity(r.extra.severity),
      message: String(r.extra.message).trim(),
      file,
      startLine: start,
      endLine: end,
      code: source.slice(start - 1, end).join('\n'),
      context: source.slice(Math.max(0, start - 1 - CONTEXT_LINES), end + CONTEXT_LINES).join('\n'),
      ...(await relatedCode({ root: base, file: full, start: start - 1, end: end - 1, access, read })),
    });
  }
  const sorted = [...candidates.values()].sort(
    (a, b) =>
      SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) ||
      a.file.localeCompare(b.file) || a.startLine - b.startLine,
  );
  return { candidates: sorted, filesScanned: scanned.size, warnings };
}

/**
 * Files changed since `base`, plus untracked ones, relative to `target`.
 * @param {string} target
 * @param {string} base
 */
export async function changedSince(target, base) {
  if (base.startsWith('-')) throw new Error(`Invalid git ref: ${base}`);
  const git = async (/** @type {string[]} */ ...args) => {
    const { stdout } = await promisify(execFile)('git', ['-c', 'core.fsmonitor=false', '-C', target, ...args], { maxBuffer: 64_000_000 });
    return stdout.split('\0').filter(Boolean);
  };
  const [tracked, untracked] = await Promise.all([
    git('diff', '--name-only', '-z', '--relative', '--no-ext-diff', '--diff-filter=d', base, '--'),
    git('ls-files', '--others', '--exclude-standard', '-z'),
  ]);
  return [...new Set([...tracked, ...untracked])];
}

// A name match. It only helps to order the work; the reviewer reads the check itself.
const POSSIBLE_CHECK = /\b\w*(?:auth|session|permission|guard|isadmin|requireuser|currentuser|protected|verif|token)\w*/i;

/**
 * Every place a request enters the app. Rules cannot see a missing ownership
 * check, so the reviewer goes through this list.
 * @param {{ target: string, files?: string[], routesDir: string }} args
 */
export async function listRoutes({ target, files, routesDir }) {
  const { candidates, warnings } = await collectCandidates({ target, files, rulesDir: routesDir });
  const routes = candidates.map((c) => {
    const lines = c.code.split('\n').filter((l) => !/^\s*(\/\/|\/?\*)/.test(l));
    return {
      file: c.file,
      line: c.startLine,
      endLine: c.endLine,
      code: (lines[0] ?? '').trim().slice(0, 160),
      possibleCheck: lines.join('\n').match(POSSIBLE_CHECK)?.[0] ?? null,
    };
  });
  return { routes, warnings };
}

const HELP = `Usage: node scan.mjs [path] [--diff <git-ref>] [--max <n>] [--routes]

  path            Folder or file to scan (default: current folder)
  --diff <ref>    Only files changed since <ref>, e.g. HEAD or origin/main
  --max <n>       Print at most n results (default: 50 candidates or 200 routes)
  --routes        List every request handler instead, to review access checks

Prints JSON. Exit code 0 = scan ran (with or without candidates), 1 = failed.`;

async function main() {
  const { parseArgs } = await import('node:util');
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { diff: { type: 'string' }, max: { type: 'string' }, routes: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } },
  });
  if (values.help) return console.log(HELP);
  const max = Number(values.max ?? (values.routes ? 200 : 50));
  if (!Number.isInteger(max) || max < 1) throw new Error('--max must be a positive whole number.');
  if (positionals.length > 1) throw new Error('Give one path only.');

  const target = path.resolve(positionals[0] ?? '.');
  const rulesDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'rules');
  const files = values.diff === undefined ? undefined : await changedSince(target, values.diff);
  if (values.routes) {
    const { routes, warnings } = await listRoutes({ target, files, routesDir: path.join(rulesDir, '..', 'routes') });
    if (routes.length > max) warnings.push(`Showing ${max} of ${routes.length} routes. Raise --max to see the rest.`);
    console.log(JSON.stringify({ target, totalRoutes: routes.length, warnings, routes: routes.slice(0, max) }, null, 2));
    return;
  }
  const { candidates, filesScanned, warnings } = await collectCandidates({ target, files, rulesDir });
  if (candidates.length > max) warnings.push(`Showing ${max} of ${candidates.length} candidates. Raise --max to see the rest.`);
  console.log(JSON.stringify({
    target, filesScanned, totalCandidates: candidates.length, warnings,
    // An agent can open files itself, so it gets locations instead of code.
    candidates: candidates.slice(0, max).map(({ code: _code, scope: _scope, related, ...c }) => ({
      ...c, related: related.map((r) => `${r.name} (${r.file}:${r.line})`),
    })),
  }, null, 2));
}

// realpath: skill installers often symlink this folder.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(`VulnSift: ${err.message}`);
    process.exit(1);
  });
}
