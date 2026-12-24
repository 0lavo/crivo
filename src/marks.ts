/** A file without blocks is marked by the version of its content; one with blocks, block by block. */
type Mark = string | { blocks: string[]; /** All of them were, when this was saved. */ whole: boolean };
/** What was reviewed. Kept in the app's own storage, outside the repository. */
export type Marks = Record<string, Mark>;
type Store = Pick<Storage, "getItem" | "setItem">;
type File = { path: string; version: string; blocks?: string[] };

const key = (root: string, branch: string) => `reviewed:${JSON.stringify([root, branch])}`;

export function loadMarks(store: Store, root: string, branch: string): Marks {
  try {
    const held = JSON.parse(store.getItem(key(root, branch)) ?? "{}");
    if (held && typeof held === "object" && !Array.isArray(held)) return held;
  } catch {
    // Damaged: the files are simply to review again.
  }
  return {};
}

export function saveMark(store: Store, root: string, branch: string, file: File, reviewed: boolean): Marks {
  const marks = loadMarks(store, root, branch);
  if (!reviewed) delete marks[file.path];
  else marks[file.path] = file.blocks?.length ? { blocks: file.blocks, whole: true } : file.version;
  store.setItem(key(root, branch), JSON.stringify(marks));
  return marks;
}

/** Which of the file's blocks are reviewed, in their order. */
export function reviewedBlocks(marks: Marks, file: File): boolean[] {
  const mark = Object.hasOwn(marks, file.path) ? marks[file.path] : undefined;
  const held = typeof mark === "object" ? mark.blocks : [];
  return (file.blocks ?? []).map((block) => held.includes(block) || allTwinsWere(held, block));
}

/** There were more blocks like this one and all were read: whichever are left, they were. */
function allTwinsWere(held: string[], block: string) {
  const [content, place] = block.split(":");
  const then = held.filter((other) => other.startsWith(`${content}:`));
  const count = Number(then[0]?.split("/")[1]);
  return count === then.length && count > Number(place.split("/")[1]);
}

export function saveBlockMark(
  store: Store,
  root: string,
  branch: string,
  file: File,
  index: number,
  reviewed: boolean,
): Marks {
  const marks = loadMarks(store, root, branch);
  const done = reviewedBlocks(marks, file);
  done[index] = reviewed;
  const blocks = file.blocks!.filter((_, i) => done[i]);
  if (blocks.length) marks[file.path] = { blocks, whole: blocks.length === file.blocks!.length };
  else delete marks[file.path];
  store.setItem(key(root, branch), JSON.stringify(marks));
  return marks;
}

export function reviewState(marks: Marks, file: File): "reviewed" | "changed" | "pending" {
  if (!Object.hasOwn(marks, file.path)) return "pending";
  const mark = marks[file.path];
  if (!file.blocks?.length) return mark === file.version ? "reviewed" : "changed";
  if (reviewedBlocks(marks, file).every(Boolean)) return "reviewed";
  // It was all read once, or a block that was read is no longer there as it was.
  const stale = typeof mark !== "object" || mark.whole || mark.blocks.some((block) => !file.blocks!.includes(block));
  return stale ? "changed" : "pending";
}

/** A valid mark of a whole file becomes one of all its blocks. */
export function migrateMarks(store: Store, root: string, branch: string, files: File[]): Marks {
  const marks = loadMarks(store, root, branch);
  let moved = false;
  for (const file of files) {
    if (!file.blocks?.length || !Object.hasOwn(marks, file.path) || marks[file.path] !== file.version) continue;
    marks[file.path] = { blocks: file.blocks, whole: true };
    moved = true;
  }
  if (moved) store.setItem(key(root, branch), JSON.stringify(marks));
  return marks;
}
