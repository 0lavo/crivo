import type { readDiff } from "./diff";

/** A place the text was found: line from 1, of the new file or, if removed, of the old one. */
export type Match = { removed: boolean; line: number; from: number; to: number };

/** Where `text` is in `line`, as typed but in any case. */
export function positions(line: string, text: string): [number, number][] {
  if (!text) return [];
  const literal = new RegExp(text.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&"), "giu");
  return [...line.matchAll(literal)].map((m) => [m.index, m.index + m[0].length]);
}

const lines = (text: string) => (text === "" ? [] : text.replace(/\n$/, "").split("\n"));

export function findInDiff(diff: ReturnType<typeof readDiff>, text: string): Match[] {
  return lines(diff.newText.replace(/\r\n/g, "\n")).flatMap((line, i) =>
    positions(line, text).map(([from, to]) => ({ removed: false, line: i + 1, from, to })),
  );
}
