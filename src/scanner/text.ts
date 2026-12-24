/** Control characters, and marks that reorder or hide text on screen. */
const INVISIBLE = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g;

/** Untrusted text for a terminal: no escape codes, line breaks kept. */
export function plain(text: string): string {
  return text.replace(INVISIBLE, '');
}

/** The same on one line. In GitHub Actions a line starting with `::` is a command. */
export function oneLine(text: string): string {
  return plain(text.replace(/\s+/g, ' ')).trim();
}
