import type { readDiff } from "./diff";

/**
 * The two sides of a diff as the editor takes them. A change that reaches the last line needs one
 * more line to end on, which the view hides: `tail` says it was added.
 */
export function editorDocs({ oldLines, newLines, changes }: ReturnType<typeof readDiff>) {
  const tail = changes.some((c) => c.toA === oldLines.length || c.toB === newLines.length);
  // The editor takes at least one line.
  const doc = (text: string[]) => (!text.length ? [""] : tail ? [...text, ""] : text);
  return { tail, old: doc(oldLines), current: doc(newLines) };
}
