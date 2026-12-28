/** The project view: the folders and files of a list of paths, as rows from top to bottom. */

export type Row = {
  path: string;
  name: string;
  depth: number;
  folder: boolean;
  open: boolean;
  /** Of a changed file, its status; of a folder that holds one, "changed". */
  change?: string;
};

type Folder = { folders: Map<string, Folder>; files: string[] };

const byName = (a: string, b: string) => a.localeCompare(b, "en");

/** The rows on screen with these folders open; a folder's path ends in "/". */
export function rows(paths: string[], open: Set<string>, changed = new Map<string, string>()): Row[] {
  const root: Folder = { folders: new Map(), files: [] };
  for (const path of paths) {
    const names = path.split("/");
    const file = names.pop()!;
    let folder = root;
    for (const name of names) {
      let inside = folder.folders.get(name);
      if (!inside) folder.folders.set(name, (inside = { folders: new Map(), files: [] }));
      folder = inside;
    }
    folder.files.push(file);
  }
  // Only of what is in the tree: a deleted file marks nothing.
  const marked = new Set<string>();
  for (const path of paths) {
    if (!changed.has(path)) continue;
    for (let at = path.indexOf("/"); at >= 0; at = path.indexOf("/", at + 1)) marked.add(path.slice(0, at + 1));
  }
  const found: Row[] = [];
  const walk = (folder: Folder, at: string, depth: number) => {
    for (const name of [...folder.folders.keys()].sort(byName)) {
      const path = `${at}${name}/`;
      const change = marked.has(path) ? "changed" : undefined;
      found.push({ path, name, depth, folder: true, open: open.has(path), change });
      if (open.has(path)) walk(folder.folders.get(name)!, path, depth + 1);
    }
    for (const name of folder.files.sort(byName)) {
      found.push({ path: at + name, name, depth, folder: false, open: false, change: changed.get(at + name) });
    }
  };
  walk(root, "", 0);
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
