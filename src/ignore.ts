/**
 * The files Crivo was told to leave out of the list: kept per repository in the app's own storage,
 * never in the repository. A rule is a file's path, or a folder's, ending in "/".
 */
const covers = (rule: string, path: string) => (rule.endsWith("/") ? path.startsWith(rule) : path === rule);

/** Only what Git does not track yet can be ignored: a tracked file always shows. */
export function splitIgnored<T extends { path: string; untracked: boolean }>(files: T[], ignored: string[]) {
  const shown: T[] = [];
  const hidden: { file: T; rules: string[] }[] = [];
  for (const file of files) {
    const rules = file.untracked ? ignored.filter((rule) => covers(rule, file.path)) : [];
    if (rules.length) hidden.push({ file, rules });
    else shown.push(file);
  }
  return { shown, hidden };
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

/** Every folder that holds `path`, the outermost first, as rules. */
export const foldersOf = (path: string) =>
  [...path.matchAll(/\//g)].map((slash) => path.slice(0, slash.index + 1));
