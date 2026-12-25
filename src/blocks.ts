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

/** What tells each block of a file apart, in their order: its content and what surrounds it. */
export function blockKeys(diff: ReturnType<typeof readDiff>): string[] {
  const old = diff.oldDoc.split("\n");
  // The empty line `readDiff` adds for a change at the end comes and goes with the other blocks.
  if (diff.tail) old.pop();
  const current = diff.newDoc.split("\n");
  const blocks = diff.changes.map((c) => {
    const content = fingerprint(JSON.stringify([old.slice(c.fromA, c.toA), current.slice(c.fromB, c.toB)]));
    // From the old file, which a change to a neighbouring block leaves alone.
    const before = old.slice(Math.max(0, c.fromA - AROUND), c.fromA);
    const context = fingerprint(JSON.stringify([before, old.slice(c.toA, c.toA + AROUND)]));
    return { content, context, alike: `${content}@${context}` };
  });
  const count = new Map<string, number>();
  for (const { content, alike } of blocks) {
    count.set(content, (count.get(content) ?? 0) + 1);
    count.set(alike, (count.get(alike) ?? 0) + 1);
  }
  // Among those that look the same, the place says which; then how many there are of them, and of
  // the content.
  const seen = new Map<string, number>();
  return blocks.map(({ content, context, alike }) => {
    const place = seen.get(alike) ?? 0;
    seen.set(alike, place + 1);
    return `${content}:${place}/${count.get(alike)}/${count.get(content)}@${context}`;
  });
}
