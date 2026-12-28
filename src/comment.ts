/** What is pasted into Claude Code's input for a Comment. It is never sent from here. */
import type { Text } from "@codemirror/state";

export type Picked = { first: number; last: number; snippet: string };

/** Only text, new lines and tabs: an escape from the file would end the paste, and the rest be typed. */
const plain = (text: string) => text.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, "");

export function commentText(path: string, { first, last, snippet }: Picked, comment: string) {
  const code = plain(snippet);
  const longest = Math.max(2, ...(code.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(longest + 1);
  const lines = first === last ? `line ${first}` : `lines ${first}-${last}`;
  return `In \`${plain(path)}\`, ${lines}:\n${fence}\n${code}\n${fence}\n${plain(comment).trim()}\nChange only this part.\n\n`;
}

/** The whole lines a selection touches; nothing for a caret. */
export function selectedLines(doc: Text, from: number, to: number): Picked | undefined {
  if (from === to) return;
  const first = doc.lineAt(from);
  const end = doc.lineAt(to);
  const last = end.from === to ? doc.line(end.number - 1) : end;
  return { first: first.number, last: last.number, snippet: doc.sliceString(first.from, last.to) };
}
