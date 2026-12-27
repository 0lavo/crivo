/**
 * The files Crivo was told to leave out of the list: kept per repository in the app's own storage,
 * never in the repository. A rule is a file's path, or a folder's, ending in "/".
 */
type Ignorable = { path: string; untracked: boolean; folders: string[] };

/**
 * Only what Git does not track yet can be ignored: a tracked file always shows. A folder's rule
 * takes the file only while that folder is one it can be ignored with.
 */
export function splitIgnored<T extends Ignorable>(files: T[], ignored: string[]) {
  const shown: T[] = [];
  const hidden: { file: T; rules: string[] }[] = [];
  for (const file of files) {
    const rules = file.untracked ? ignored.filter((rule) => rule === file.path || file.folders.includes(rule)) : [];
    if (rules.length) hidden.push({ file, rules });
    else shown.push(file);
  }
  return { shown, hidden };
}

/** What `repository_state` says: the untracked files apart, each with its size and date. */
export type State = { tracked: string; untracked: [path: string, stamp: string][] };

/** What a refresh could show differently: the state without what is ignored. */
export function seenState({ tracked, untracked }: State, ignored: string[], hidden: { rules: string[] }[]) {
  // A folder's rule counts while it hides something: only then is it known to hold nothing Git tracks.
  const folders = hidden.flatMap(({ rules }) => rules).filter((rule) => rule.endsWith("/"));
  const seen = untracked.filter(([path]) => !ignored.includes(path) && !folders.some((folder) => path.startsWith(folder)));
  return JSON.stringify([tracked, seen]);
}

type Store = Pick<Storage, "getItem" | "setItem">;

const key = (root: string) => `ignored:${root}`;

export function loadIgnored(store: Store, root: string): string[] {
  try {
    const held = JSON.parse(store.getItem(key(root)) ?? "[]");
    if (Array.isArray(held)) return held.filter((rule) => typeof rule === "string");
  } catch {
    // Damaged: everything shows again.
  }
  return [];
}

function save(store: Store, root: string, rules: string[]) {
  store.setItem(key(root), JSON.stringify(rules));
  return rules;
}

export const ignore = (store: Store, root: string, rule: string) =>
  save(store, root, [...loadIgnored(store, root).filter((held) => held !== rule), rule]);

export const stopIgnoring = (store: Store, root: string, rules: string[]) =>
  save(store, root, loadIgnored(store, root).filter((held) => !rules.includes(held)));

/**
 * The file that was open, after another reading: under the same name, or else the one it was renamed
 * to. An ignored one too, which is out of the list and not without changes.
 */
export function reopened<T extends { path: string; old_path: string | null }>(
  split: { shown: T[]; hidden: { file: T }[] },
  path: string | undefined,
) {
  if (path === undefined) return undefined;
  const all = [...split.shown, ...split.hidden.map(({ file }) => file)];
  return all.find((file) => file.path === path) ?? all.find((file) => file.old_path === path);
}
