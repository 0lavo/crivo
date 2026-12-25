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

/** A block's key, as `blockKeys` writes it: `content:place/of/copies@context`. */
function parse(key: string) {
  const [head, context = ""] = key.split("@");
  const [content, counts = ""] = head.split(":");
  const [place = 0, of = 1, copies = of] = counts.split("/").map(Number);
  // Those of one `alike` look the same, surroundings included; `place` says which of them.
  const alike = `${content}@${context}`;
  return { content, context, alike, at: `${alike} ${place}/${of}`, place, of, copies };
}

/** Which of the file's blocks are reviewed, in their order. */
export function reviewedBlocks(marks: Marks, file: File): boolean[] {
  const mark = Object.hasOwn(marks, file.path) ? marks[file.path] : undefined;
  const held = new Set(typeof mark === "object" ? mark.blocks : []);
  const read = new Set<string>();
  // Content that was in one place only.
  const single = new Set<string>();
  // For those that looked alike: how many were read, out of how many there were.
  const tally = new Map<string, { read: number; of: number }>();
  for (const key of held) {
    const { content, alike, at, of, copies } = parse(key);
    read.add(at);
    if (copies === 1) single.add(content);
    tally.set(alike, { read: (tally.get(alike)?.read ?? 0) + 1, of });
  }
  return (file.blocks ?? []).map((key) => {
    const { content, alike, at, of, copies } = parse(key);
    // Alone then and now: whatever surrounds it, it is the same block.
    if (copies === 1 && single.has(content)) return true;
    // As many look like this as before: the place among them says which.
    if (read.has(at)) return true;
    // There were more and all were read: whichever are left, they were. With one more than there
    // were, or some unread, nothing says which is which.
    const then = tally.get(alike);
    return then !== undefined && then.read === then.of && of < then.of;
  });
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
  // It was all read once, or fewer are read now than were: one of those is no longer there.
  const stale =
    typeof mark !== "object" || mark.whole || reviewedBlocks(marks, file).filter(Boolean).length < mark.blocks.length;
  return stale ? "changed" : "pending";
}

/**
 * What each open of the repository settles. A valid mark of a whole file becomes one of all its
 * blocks; a block marked while alone, and now seen with a copy, stops being known by its content.
 */
export function migrateMarks(store: Store, root: string, branch: string, files: File[]): Marks {
  const marks = loadMarks(store, root, branch);
  let moved = false;
  for (const file of files) {
    if (!file.blocks?.length || !Object.hasOwn(marks, file.path)) continue;
    const mark = marks[file.path];
    if (typeof mark === "string") {
      if (mark !== file.version) continue;
      marks[file.path] = { blocks: file.blocks, whole: true };
      moved = true;
      continue;
    }
    const repeated = new Map(file.blocks.map(parse).map((block) => [block.content, block.copies]));
    mark.blocks = mark.blocks.map((key) => {
      const { content, context, place, of, copies } = parse(key);
      const now = repeated.get(content) ?? 0;
      if (copies !== 1 || now < 2) return key;
      moved = true;
      return `${content}:${place}/${of}/${now}@${context}`;
    });
  }
  if (moved) store.setItem(key(root, branch), JSON.stringify(marks));
  return marks;
}
