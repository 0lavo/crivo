import type { readDiff } from "./diff";

/** A short fingerprint of `text` (cyrb53): the marks keep it in place of the block's lines. */
function fingerprint(text: string) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** The lines of the old file looked at on each side of a block. */
const AROUND = 3;

/**
 * What tells each block of a file apart, in their order: `content:place/count@context`, where the
 * place and the count are among those with the same content and surroundings.
 *
 * Bytes that are not UTF-8 all arrive as the same character, so in such a file the text does not
 * say whether a block changed: the keys also carry the file's `version`.
 */
export function blockKeys(diff: ReturnType<typeof readDiff>, version = ""): string[] {
  const old = diff.oldDoc.split("\n");
  // The empty line `readDiff` adds for a change at the end comes and goes with the other blocks.
  if (diff.tail) old.pop();
  const current = diff.newDoc.split("\n");
  const lossy = diff.oldDoc.includes("\uFFFD") || diff.newDoc.includes("\uFFFD");
  const blocks = diff.changes.map((c) => {
    const content = fingerprint(JSON.stringify([old.slice(c.fromA, c.toA), current.slice(c.fromB, c.toB)]));
    // From the old file, which a change to a neighbouring block leaves alone.
    const before = old.slice(Math.max(0, c.fromA - AROUND), c.fromA);
    const context = fingerprint(JSON.stringify([before, old.slice(c.toA, c.toA + AROUND)]));
    return { content, context, alike: `${content}@${context}` };
  });
  const count = new Map<string, number>();
  for (const { alike } of blocks) count.set(alike, (count.get(alike) ?? 0) + 1);
  const seen = new Map<string, number>();
  return blocks.map(({ content, context, alike }) => {
    const place = seen.get(alike) ?? 0;
    seen.set(alike, place + 1);
    return `${content}:${place}/${count.get(alike)}@${context}${lossy ? `#${version}` : ""}`;
  });
}

/** What the editor drew for a line: the text alone or, with widgets around it, their parts. */
type Drawn = { top: number; bottom: number; type: unknown };

/**
 * Whether any changed line of a block is between `from` and `to`. `first` is what was drawn where
 * the block starts and `last` where its last added line is; with only removed lines, both are the
 * line that comes after them.
 */
export function onScreen(first: Drawn, last: Drawn, added: boolean, from: number, to: number): boolean {
  // With only removed lines, the line under them is not part of the block.
  const text = !added && Array.isArray(last.type) ? (last.type.at(-1) as Drawn) : undefined;
  return (text ? text.top : last.bottom) > from && first.top < to;
}
