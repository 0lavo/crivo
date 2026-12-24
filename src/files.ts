export type ChangedFile = {
  path: string;
  status: "new" | "changed" | "deleted" | "renamed";
  old_path: string | null;
};

/** Alphabetical, the way people read it: case and accents do not push a name to the end. */
export function sortByPath<T extends { path: string }>(files: T[]): T[] {
  return files.toSorted((a, b) => a.path.localeCompare(b.path, "en"));
}
