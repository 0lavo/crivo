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

/** Keys already taken apart: a file can have thousands, asked about again at each mark. */
const parsed = new Map<string, ReturnType<typeof split>>();

function parse(key: string) {
  let parts = parsed.get(key);
  if (!parts) parsed.set(key, (parts = split(key)));
  return parts;
}

/** A block's key, as `blockKeys` writes it: `content:place/of/copies@context`. */
function split(key: string) {
  const [head, context = ""] = key.split("@");
  const [content, counts = ""] = head.split(":");
  const [place = 0, of = 1, copies = of] = counts.split("/").map(Number);
  // Those of one `alike` look the same, surroundings included; `place` says which of them.
  const alike = `${content}@${context}`;
  return { content, context, alike, at: `${alike} ${place}/${of}`, place, of, copies };
}

/**
 * How a block still read is written again. One whose content the mark had in two places must not
 * come to look like it was alone when it was marked: it would then be known by its content.
 */
function rewriter(held: string[]) {
  const repeated = new Set(held.map(parse).flatMap(({ content, copies }) => (copies > 1 ? [content] : [])));
  return (key: string) => {
    const { content, context, place, of, copies } = parse(key);
    return copies === 1 && repeated.has(content) ? `${content}:${place}/${of}/2@${context}` : key;
  };
}

/** Which of the file's blocks are reviewed, in their order. */
export function reviewedBlocks(marks: Marks, file: File): boolean[] {
  const mark = Object.hasOwn(marks, file.path) ? marks[file.path] : undefined;
  const held = new Set(typeof mark === "object" ? mark.blocks : []);
  const blocks = file.blocks ?? [];
  // Nothing marked, or nothing changed since: there is no key to take apart.
  if (!held.size) return blocks.map(() => false);
  if (blocks.every((key) => held.has(key))) return blocks.map(() => true);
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
  return blocks.map((key) => {
    if (held.has(key)) return true;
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
  const mark = marks[file.path];
  const rewrite = rewriter(typeof mark === "object" ? mark.blocks : []);
  // The one being marked is read now, as it stands; the others keep what was known of them.
  const blocks = file.blocks!.flatMap((key, i) => (done[i] ? [i === index ? key : rewrite(key)] : []));
  if (blocks.length) marks[file.path] = { blocks, whole: blocks.length === file.blocks!.length };
  else delete marks[file.path];
  store.setItem(key(root, branch), JSON.stringify(marks));
  return marks;
}

export function reviewState(marks: Marks, file: File): "reviewed" | "changed" | "pending" {
  if (!Object.hasOwn(marks, file.path)) return "pending";
  const mark = marks[file.path];
  if (!file.blocks?.length) return mark === file.version ? "reviewed" : "changed";
  const done = reviewedBlocks(marks, file);
  if (done.every(Boolean)) return "reviewed";
  // It was all read once, or fewer are read now than were: one of those is no longer there.
  const stale = typeof mark !== "object" || mark.whole || done.filter(Boolean).length < mark.blocks.length;
  return stale ? "changed" : "pending";
}

/**
 * What each open of the repository settles. A valid mark of a whole file becomes one of all its
 * blocks. A mark of blocks then holds only for what is recognised now: what is in doubt once must
 * not be told apart later by its order.
 */
export function migrateMarks(store: Store, root: string, branch: string, files: File[]): Marks {
  const marks = loadMarks(store, root, branch);
  let moved = false;
  const listed = new Map(files.map((file) => [file.path, file]));
  // Every mark, not only those of the listed files: one that left the diff has none of its blocks.
  for (const [path, mark] of Object.entries(marks)) {
    const file = listed.get(path);
    const now = file?.blocks ?? [];
    if (typeof mark === "string") {
      if (!now.length || mark !== file!.version) continue;
      marks[path] = { blocks: now, whole: true };
      moved = true;
      continue;
    }
    const done = reviewedBlocks(marks, { path, version: "", blocks: now });
    // By their keys of today.
    const read = now.filter((_, i) => done[i]).map(rewriter(mark.blocks));
    // Nowhere in the file: there is nothing to take it for, should it come back. Not so for one of
    // several that look alike and were not all read: how many there are changed.
    const there = new Set(now.map((key) => parse(key).content));
    const alikeRead = new Map<string, number>();
    for (const { alike } of mark.blocks.map(parse)) alikeRead.set(alike, (alikeRead.get(alike) ?? 0) + 1);
    const gone = mark.blocks.filter((key) => {
      const { content, alike, of } = parse(key);
      return !there.has(content) && alikeRead.get(alike) === of;
    });
    // Kept only so that the file still says it changed: "-" is no block's content.
    const doubt = Array<string>(Math.max(0, mark.blocks.length - read.length - gone.length)).fill("-");
    const blocks = [...read, ...gone, ...doubt];
    if (JSON.stringify(blocks) === JSON.stringify(mark.blocks)) continue;
    mark.blocks = blocks;
    moved = true;
  }
  if (moved) store.setItem(key(root, branch), JSON.stringify(marks));
  return marks;
}
