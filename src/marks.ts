/** The files marked as reviewed. Kept in the app's own storage, outside the repository. */
export type Marks = Record<string, string>;
type Store = Pick<Storage, "getItem" | "setItem">;
type File = { path: string; version: string };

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
  if (reviewed) marks[file.path] = file.version;
  else delete marks[file.path];
  store.setItem(key(root, branch), JSON.stringify(marks));
  return marks;
}

export function reviewState(marks: Marks, file: File): "reviewed" | "changed" | "pending" {
  if (!Object.hasOwn(marks, file.path)) return "pending";
  return marks[file.path] === file.version ? "reviewed" : "changed";
}
