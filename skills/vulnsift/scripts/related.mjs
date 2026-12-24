/**
 * Finds the function around a match and the project code it relies on.
 *
 * A reviewer that sees only a helper's name tends to trust it, so show what the
 * helper does, and list the ones whose code could not be found.
 *
 * ponytail: works from indentation and import text, not a parser. Oddly
 * formatted code ends up in `unseen`, so the reviewer is told about the gap.
 */
import path from 'node:path';
import { resolveInsideRoot } from './scan.mjs';

const MAX_SCOPE_LINES = 120;
const MAX_HELPERS = 6;
const MAX_HELPER_LINES = 40;
const MAX_LINE = 1000; // skip minified lines
// Past these sizes a file is generated, or written to slow the scan down.
const MAX_SCOPE_CHARS = 20_000;
const MAX_IMPORT_CHARS = 300_000;
const MAX_NAMES = 300;
const EXTENSIONS = ['', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '/index.ts', '/index.tsx', '/index.js'];
const LOOKS_LIKE_CHECK = /auth|sess|perm|guard|valid|sanit|escap|allow|safe|check|verif|own|user|admin|token|require|ensure/i;

/**
 * @typedef {object} Helper
 * @property {string} name
 * @property {string} file
 * @property {number} line
 * @property {string} code
 */

const indentOf = (/** @type {string} */ line) => line.length - line.trimStart().length;
const opens = (/** @type {string} */ line) => /[{([,=>]$/.test(line.trimEnd());
const closes = (/** @type {string} */ line) => /^[})\]]/.test(line.trimStart());

/**
 * Last line of the block that opens at `start`.
 * @param {string[]} lines
 * @param {number} start
 * @param {number} max
 */
function blockEnd(lines, start, max) {
  if (!opens(lines[start])) return start;
  const indent = indentOf(lines[start]);
  const last = Math.min(lines.length, start + max) - 1;
  for (let i = start + 1; i <= last; i++) {
    if (!lines[i].trim() || indentOf(lines[i]) > indent) continue;
    if (!closes(lines[i])) return i - 1;
    if (!opens(lines[i])) return i; // `} catch {` and `) {` go on
  }
  return last;
}

/**
 * The largest enclosing block that is still short enough to read.
 * @param {string[]} lines
 * @param {number} start
 * @param {number} end
 */
function enclosing(lines, start, end) {
  let [from, to] = [start, end];
  let indent = indentOf(lines[start]);
  for (let i = start - 1; i >= 0 && indent > 0; i--) {
    if (!lines[i].trim() || indentOf(lines[i]) >= indent || closes(lines[i])) continue;
    indent = indentOf(lines[i]);
    const close = blockEnd(lines, i, MAX_SCOPE_LINES + 1);
    if (close - i >= MAX_SCOPE_LINES) break;
    if (close >= end) [from, to] = [i, close];
  }
  return [from, to];
}

/**
 * Names a file takes from other project files. Lengths are bounded because the
 * text is untrusted.
 * @param {string} text
 */
function localImports(text) {
  /** @type {Map<string, { from: string, name: string }>} */
  const found = new Map();
  const statements = [
    ...text.matchAll(/\bimport\s(?!type\s)([^'";]{1,2000}?)\bfrom\s{0,20}['"]([^'"\n]{1,300})['"]/g),
    ...text.matchAll(/\b(?:const|let|var)\s{1,20}(\{[^}]{1,2000}\}|[\w$]{1,100})\s{0,20}=\s{0,20}require\(\s{0,20}['"]([^'"\n]{1,300})['"]/g),
  ];
  for (const [, clause, from] of statements) {
    if (!/^(\.{1,2}\/|[@~]\/)/.test(from)) continue;
    const named = clause.match(/\{([^}]*)\}/)?.[1] ?? '';
    for (const part of named.split(',')) {
      if (/^\s*type\s/.test(part)) continue;
      const [name, local = name] = part.trim().split(/ as |:/).map((s) => s.trim());
      if (/^[\w$]+$/.test(local)) found.set(local, { from, name });
    }
    // `foo` or `* as foo`: the last word outside the braces.
    const whole = clause.replace(/\{[^}]*\}/, '').match(/[\w$]+/g)?.at(-1);
    if (whole) found.set(whole, { from, name: 'default' });
  }
  return found;
}

/** @type {WeakMap<string[], ReturnType<typeof localImports>>} */
const importCache = new WeakMap();

/** @param {string[]} lines */
function importsOf(lines) {
  const known = importCache.get(lines) ?? localImports(lines.join('\n').slice(0, MAX_IMPORT_CHARS));
  importCache.set(lines, known);
  return known;
}

/**
 * Index of the line that defines `name`, or -1.
 * @param {string[]} lines
 * @param {string} name
 */
function definitionLine(lines, name) {
  const n = name.replace(/\$/g, '\\$&');
  const re = name === 'default'
    ? /^(export default|module\.exports\s*=)/
    : new RegExp([
        `^(export )?(default )?(async )?function\\*? ?${n}\\b`,
        `^(export )?(const|let|var|class) ${n}\\b(?!\\s*=\\s*require)`,
        `^(module\\.)?exports\\.${n}\\s*=`,
        `^((public|private|protected|static|async) )*${n}\\s*\\([^;]*\\{$`,
        `^${n}\\s*[:=]\\s*(async\\s*)?(function|\\()`,
      ].join('|'));
  return lines.findIndex((l) => l.length < MAX_LINE && re.test(l.trim()));
}

/**
 * @param {string} root
 * @param {string} fromFile
 * @param {string} spec
 */
async function resolveImport(root, fromFile, spec) {
  /** @type {string[]} */
  const bases = [];
  if (spec.startsWith('.')) bases.push(path.resolve(path.dirname(fromFile), spec));
  // `@/` and `~/` mean the project root or its src folder. Try the nearest first.
  else for (const dir of foldersUpTo(root, fromFile)) bases.push(path.join(dir, spec.slice(2)), path.join(dir, 'src', spec.slice(2)));
  for (const b of bases) {
    // TypeScript projects import `./x.js` when the file is `x.ts`.
    for (const base of new Set([b, b.replace(/\.[cm]?jsx?$/, '')])) {
      for (const ext of EXTENSIONS) {
        const file = await resolveInsideRoot(root, base + ext);
        if (file && /\.[cm]?[jt]sx?$/.test(file)) return file;
      }
    }
  }
  return null;
}

/** @param {string} root @param {string} file */
function foldersUpTo(root, file) {
  const dirs = [path.dirname(file)];
  while (dirs[dirs.length - 1] !== root && path.dirname(dirs[dirs.length - 1]) !== dirs[dirs.length - 1]) {
    dirs.push(path.dirname(dirs[dirs.length - 1]));
  }
  return dirs;
}

/**
 * @param {object} args
 * @param {string} args.root       Real path of the scanned folder.
 * @param {string} args.file       Real path of the flagged file.
 * @param {number} args.start      First flagged line, from 0.
 * @param {number} args.end        Last flagged line, from 0.
 * @param {boolean} args.access    Also show checks that run before the handler.
 * @param {(file: string) => Promise<string[]>} args.read  Lines with secrets masked.
 * @returns {Promise<{ scope: string, related: Helper[], unseen: string[] }>}
 */
export async function relatedCode({ root, file, start, end, access, read }) {
  const lines = await read(file);
  const [from, to] = enclosing(lines, start, end);
  const scope = lines.slice(from, to + 1).join('\n');
  if (scope.length > MAX_SCOPE_CHARS) return { scope: '', related: [], unseen: ['(this code is too long to look up its helpers)'] };
  /** @type {Helper[]} */ const related = [];
  /** @type {string[]} */ const unseen = [];

  /** @type {(name: string, where: string, src: string[], line: number) => void} */
  const add = (name, where, src, line) => {
    const code = src.slice(line, blockEnd(src, line, MAX_HELPER_LINES) + 1).join('\n');
    related.push({ name, file: path.relative(root, where), line: line + 1, code });
  };

  /** Follows re-exports, which are common in index files. @type {(where: string, name: string, depth: number) => Promise<boolean>} */
  const addFrom = async (where, name, depth) => {
    const src = await read(where);
    const line = definitionLine(src, name);
    if (line >= 0) {
      add(name, where, src, line);
      return true;
    }
    if (depth === 0) return false;
    for (const [, what, spec] of src.join('\n').slice(0, MAX_IMPORT_CHARS).matchAll(/\bexport\s{0,20}(\*|\{[^}]{1,2000}\})\s{0,20}from\s{0,20}['"]([^'"\n]{1,300})['"]/g)) {
      if (what !== '*' && !what.match(/[\w$]+/g)?.includes(name)) continue;
      const next = await resolveImport(root, where, spec);
      if (next && (await addFrom(next, name, depth - 1))) return true;
    }
    return false;
  };

  let setup = '';
  if (access) {
    setup = lines
      .flatMap((l, i) => (l.includes('.use(') && (i < from || i > to) ? [`${i + 1}: ${l.trim().slice(0, 200)}`] : []))
      .slice(0, 15).join('\n');
    if (setup) related.push({ name: 'router setup', file: path.relative(root, file), line: 1, code: setup });
    const names = ['middleware.ts', 'middleware.js', 'proxy.ts', 'proxy.js'];
    for (const candidate of foldersUpTo(root, file).flatMap((dir) => names.map((n) => path.join(dir, n)))) {
      const found = await resolveInsideRoot(root, candidate);
      if (!found || found === file) continue;
      related.push({ name: 'middleware', file: path.relative(root, found), line: 1, code: (await read(found)).slice(0, 80).join('\n') });
      break;
    }
  }

  const imports = importsOf(lines);
  const used = [...new Set(`${scope}\n${setup}`.match(/[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)?/g) ?? [])].slice(0, MAX_NAMES);
  // Checks first: they decide the verdict, and only a few helpers fit.
  used.sort((a, b) => Number(LOOKS_LIKE_CHECK.test(b)) - Number(LOOKS_LIKE_CHECK.test(a)));
  /** @type {Set<string>} */ const seen = new Set();
  let shown = 0;
  for (const ref of used) {
    const [head, member] = ref.split('.');
    const imported = imports.get(head);
    const name = imported ? (member && imported.name === 'default' ? member : imported.name) : head;
    const key = `${imported?.from ?? ''}:${name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (imported) {
      const source = shown < MAX_HELPERS ? await resolveImport(root, file, imported.from) : null;
      if (source && (await addFrom(source, name, 2))) shown++;
      else unseen.push(ref);
      continue;
    }
    const line = definitionLine(lines, head);
    if (line < 0 || (line >= from && line <= to)) continue;
    if (shown < MAX_HELPERS) {
      shown++;
      add(head, file, lines, line);
    } else unseen.push(ref);
  }
  return { scope, related, unseen: unseen.slice(0, 20) };
}
