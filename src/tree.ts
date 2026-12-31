/** The project view: the folders that were read, as rows from top to bottom. */

/** One thing in a folder, as it is on disk. */
export type Entry = {
  name: string;
  folder: boolean;
  gitignored: boolean;
  /** A link that leads outside the repository: listed, never entered or opened. */
  outside: boolean;
};

export type Row = Entry & {
  path: string;
  depth: number;
  open: boolean;
  /** Of a changed file, its status; of a folder that holds one, "changed". */
  change?: string;
};

const byName = (a: Entry, b: Entry) => Number(b.folder) - Number(a.folder) || a.name.localeCompare(b.name, "en");

/** The rows on screen with these folders open; a folder's path ends in "/", and the root's is "". */
export function rows(folders: Map<string, Entry[]>, open: Set<string>, changed = new Map<string, string>()): Row[] {
  const marked = new Set<string>();
  for (const [path, status] of changed) {
    // A deleted file is not in the tree: it marks nothing.
    if (status === "deleted") continue;
    for (let at = path.indexOf("/"); at >= 0; at = path.indexOf("/", at + 1)) marked.add(path.slice(0, at + 1));
  }
  const found: Row[] = [];
  const walk = (at: string, depth: number, within: boolean) => {
    for (const entry of (folders.get(at) ?? []).toSorted(byName)) {
      const folder = entry.folder && !entry.outside;
      const path = `${at}${entry.name}${folder ? "/" : ""}`;
      // Git is not asked about everything inside: what a gitignored folder holds is gitignored too.
      const gitignored = within || entry.gitignored;
      const expanded = folder && open.has(path);
      const change = folder ? (marked.has(path) ? "changed" : undefined) : changed.get(path);
      found.push({ ...entry, folder, gitignored, path, depth, open: expanded, change });
      if (expanded) walk(path, depth + 1, gitignored);
    }
  };
  walk("", 0, false);
  return found;
}

/** What a key does with the focus on the row `at`; nothing for a key that is not the tree's. */
export function move(list: Row[], at: string, key: string): { focus: string; toggle?: string } | undefined {
  const index = list.findIndex((row) => row.path === at);
  const row = list[index];
  if (!row) return;
  const to = (next: number) => ({ focus: list[Math.max(0, Math.min(list.length - 1, next))].path });
  if (key === "ArrowUp") return to(index - 1);
  if (key === "ArrowDown") return to(index + 1);
  if (key === "Home") return to(0);
  if (key === "End") return to(list.length - 1);
  if (key === "ArrowRight") {
    if (row.folder && !row.open) return { focus: at, toggle: at };
    return to(row.folder ? index + 1 : index);
  }
  if (key === "ArrowLeft") {
    if (row.open) return { focus: at, toggle: at };
    const above = list.slice(0, index).findLast((other) => other.depth < row.depth);
    return { focus: above?.path ?? at };
  }
}
