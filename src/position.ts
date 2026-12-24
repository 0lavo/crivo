import { diff } from "@codemirror/merge";

/** Where line `line` (from 1) of the file's text `before` is in its text `after`. */
export function sameLine(before: string, after: string, line: number): number {
  // The library compares characters: one per line, the same for equal lines.
  const ids = new Map<string, string>();
  const encode = (text: string) =>
    text
      .split("\n")
      .map((line) => {
        let id = ids.get(line);
        // shortcut: skips the surrogates and runs out after 63 000 different lines.
        if (id === undefined) ids.set(line, (id = String.fromCharCode(ids.size < 0xd800 ? ids.size : ids.size + 0x800)));
        return id;
      })
      .join("");
  const at = line - 1;
  let added = 0;
  for (const change of diff(encode(before), encode(after))) {
    if (at < change.fromA) break;
    added = change.toB - change.toA;
  }
  return at + added + 1;
}
