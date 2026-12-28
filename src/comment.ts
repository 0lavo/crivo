/** What is pasted into Claude Code's input for a Comment. It is never sent from here. */
import type { Text } from "@codemirror/state";
import type { readDiff } from "./diff";

type Diff = ReturnType<typeof readDiff>;

export type Picked = {
  first: number;
  last: number;
  snippet: string;
  removed?: ReturnType<typeof removedLines>;
};

/** What was being written about a file, while its view is not on screen. */
export type Draft = { about: Picked; text: string };

/** Only text, new lines and tabs: an escape from the file would end the paste, and the rest be typed. */
const plain = (text: string) => text.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, "");

/** Between fences longer than any in it. */
function fenced(text: string) {
  const code = plain(text);
  const longest = Math.max(2, ...(code.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(longest + 1);
  return `${fence}\n${code}\n${fence}\n`;
}

export function commentText(path: string, { first, last, snippet, removed = [] }: Picked, comment: string) {
  const lines = first === last ? `line ${first}` : `lines ${first}-${last}`;
  const gone = removed.map((block) => `Removed ${block.before ? `before line ${block.before}` : "at the end of the file"}:\n${fenced(block.lines.join("\n"))}`);
  return `In \`${plain(path)}\`, ${lines}:\n${fenced(snippet)}${gone.join("")}${plain(comment).trim()}\n\n`;
}

/** A Comment on text that has no lines of its own: a formatted page, the plan or a report. */
export const quoteText = (source: string, text: string, comment: string) =>
  `In ${plain(source)}:\n${fenced(text)}${plain(comment).trim()}\n\n`;

/** The whole lines a selection touches; nothing for a caret. */
export function selectedLines(doc: Text, from: number, to: number): Picked | undefined {
  if (from === to) return;
  const first = doc.lineAt(from);
  const end = doc.lineAt(to);
  const last = end.from === to ? doc.line(end.number - 1) : end;
  return { first: first.number, last: last.number, snippet: doc.sliceString(first.from, last.to) };
}

/** Whether other lines than the box is about were selected. */
export const elsewhere = (about: Picked, lines: Picked | undefined) =>
  Boolean(lines) && (lines!.first !== about.first || lines!.last !== about.last);

/** The box on `about` again, if its lines still read the same. */
export function reopened(about: Picked, diff: Pick<Diff, "oldLines" | "newLines" | "changes">): Picked | undefined {
  const { first, last, snippet } = about;
  if (diff.newLines.slice(first - 1, last).join("\n") !== snippet) return;
  return { ...about, removed: removedLines(diff, first, last) };
}

/** What was removed from the blocks that lines `first`–`last` touch, as `readDiff` numbers them. */
export function removedLines(
  { oldLines, newLines, changes }: Pick<Diff, "oldLines" | "newLines" | "changes">,
  first: number,
  last: number,
) {
  return changes
    .filter((c) => {
      if (c.toA === c.fromA) return false;
      // Only deleted, it sits between two lines: either one is enough.
      if (c.toB === c.fromB) return c.fromB >= first - 1 && c.fromB <= last;
      return c.fromB < last && c.toB > first - 1;
    })
    // Past the last line there is none to name.
    .map((c) => ({ before: c.fromB < newLines.length ? c.fromB + 1 : undefined, lines: oldLines.slice(c.fromA, c.toA) }));
}
