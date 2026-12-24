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

/** What tells each block of a file apart, in their order: the content, and nothing of where it is. */
export function blockKeys(diff: ReturnType<typeof readDiff>): string[] {
  const old = diff.oldDoc.split("\n");
  const current = diff.newDoc.split("\n");
  const contents = diff.changes.map((c) =>
    fingerprint(JSON.stringify([old.slice(c.fromA, c.toA), current.slice(c.fromB, c.toB)])),
  );
  const count = new Map<string, number>();
  for (const content of contents) count.set(content, (count.get(content) ?? 0) + 1);
  // How many there are is part of the key: with one more or one less, the order says nothing.
  const seen = new Map<string, number>();
  return contents.map((content) => {
    const before = seen.get(content) ?? 0;
    seen.set(content, before + 1);
    return `${content}:${before}/${count.get(content)}`;
  });
}
