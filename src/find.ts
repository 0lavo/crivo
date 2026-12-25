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

/** Every place in reading order: removed lines are not in the new file and are looked at apart. */
export function findInDiff(diff: ReturnType<typeof readDiff>, text: string): Match[] {
  const old = lines(diff.oldDoc);
  const current = lines(diff.newText.replace(/\r\n/g, "\n"));
  const found: Match[] = [];
  const look = (removed: boolean, line: string, number: number) => {
    for (const [from, to] of positions(line, text)) found.push({ removed, line: number, from, to });
  };
  // The changes are in order. One past the last line: what was removed at the end comes after it.
  let next = 0;
  for (let i = 0; i <= current.length; i++) {
    for (; diff.changes[next]?.fromB === i; next++) {
      const { fromA, toA } = diff.changes[next];
      for (let at = fromA; at < toA; at++) look(true, old[at], at + 1);
    }
    if (i < current.length) look(false, current[i], i + 1);
  }
  return found;
}

/** The line of `text` that holds `content`, the closest one to `line`: what was searched may be
    newer than what is on screen. */
export function nearestLine(text: string, line: number, content: string): number {
  const all = lines(text.replace(/\r\n/g, "\n"));
  const at = Math.max(0, Math.min(line, all.length) - 1);
  for (let distance = 0; distance < all.length; distance++) {
    for (const i of [at - distance, at + distance]) if (all[i]?.includes(content)) return i + 1;
  }
  return at + 1;
}
