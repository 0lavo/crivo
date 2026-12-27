import { diff } from "@codemirror/merge";
import { lines } from "./diff.ts";

/** Where line `line` (from 1) of the file's text `before` is in its text `after`. */
export function sameLine(before: string, after: string, line: number): number {
  // The library compares characters: one per line, the same for equal lines.
  const ids = new Map<string, string>();
  const encode = (text: string) =>
    lines(text)
      .map((line) => {
        let id = ids.get(line);
        // shortcut: skips the surrogates and runs out after 63 000 different lines.
        if (id === undefined) ids.set(line, (id = String.fromCharCode(ids.size < 0xd800 ? ids.size : ids.size + 0x800)));
        return id;
      })
      .join("");
  const old = encode(before);
  const current = encode(after);
  let at = line - 1;
  let added = 0;
  // It runs on the interface's thread: past 100 ms the library settles for a rougher answer.
  for (const change of diff(old, current, { timeout: 100 })) {
    if (at < change.fromA) break;
    // Inside a change: as far into the new lines as there are any, else what comes next.
    if (at < change.toA) {
      at = Math.min(change.fromB + at - change.fromA, Math.max(change.fromB, change.toB - 1));
      added = 0;
      break;
    }
    added = change.toB - change.toA;
  }
  return Math.max(1, Math.min(at + added + 1, current.length));
}
