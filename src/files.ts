export type ChangedFile = {
  path: string;
  status: "new" | "changed" | "deleted" | "renamed" | "unchanged";
  old_path: string | null;
  /** `null` for a binary file. */
  diff: { old: string; patch: string } | null;
  unreadable: boolean;
  /** Git does not follow it yet. */
  untracked: boolean;
  /** Of an untracked file: the folders it can be ignored with. */
  folders: string[];
  /** Changes whenever the content does. */
  version: string;
  /** What tells its blocks apart; none for a file that is not in the diff. */
  blocks?: string[];
};

/** Alphabetical, the way people read it: case and accents do not push a name to the end. */
export function sortByPath<T extends { path: string }>(files: T[]): T[] {
  return files.toSorted((a, b) => a.path.localeCompare(b.path, "en"));
}

const lockfiles = new Set([
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "Cargo.lock",
  "composer.lock",
  "go.sum",
  "packages.lock.json",
]);

/** Noise: the file is listed where it is, and its lines wait for "show". Not with a half-written
    Comment, whose box is drawn among the lines. */
export function startsClosed(path: string, changedLines: number, drafted = false): boolean {
  if (drafted) return false;
  return changedLines > 1000 || lockfiles.has(path.slice(path.lastIndexOf("/") + 1));
}

/**
 * With no changes and no file on screen nothing is being read: what arrives can show by itself.
 * Unless it is the Plan on screen, and it is no longer the one there.
 */
export function showsByItself(changes: number, open: object | "plan" | undefined, planChanged = false): boolean {
  return changes === 0 && (open === undefined || (open === "plan" && !planChanged));
}
