import ts from 'typescript';

const PARSED = /\.[cm]?[jt]sx?$/i;

/**
 * Blank out comments and keep every line in place.
 *
 * A comment cannot change what code does, but it can talk a reviewer out of a
 * real finding ("validated upstream, see SEC-12"). It uses a real parser: a
 * hand-written one could be tricked into hiding code as if it were a comment.
 */
export function stripComments(file: string, text: string): string {
  if (!PARSED.test(file)) return text;
  try {
    const kind = /\.[cm]?ts$/i.test(file) ? ts.ScriptKind.TS : ts.ScriptKind.TSX;
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
    const parts: string[] = [];
    let kept = 0;
    const visit = (node: ts.Node): void => {
      if (node.kind >= ts.SyntaxKind.FirstJSDocNode && node.kind <= ts.SyntaxKind.LastJSDocNode) return;
      const children = node.getChildren(source);
      if (children.length) return children.forEach(visit);
      // Between the end of one token and the start of the next there is only space and comments.
      const [from, to] = [node.pos, node.getStart(source)];
      if (to <= from || from < kept || !text.slice(from, to).trim()) return;
      parts.push(text.slice(kept, from), text.slice(from, to).replace(/[^\s]+/g, ''));
      kept = to;
    };
    visit(source);
    return parts.join('') + text.slice(kept);
  } catch {
    return text; // nested too deeply to walk: show the file as it is
  }
}
