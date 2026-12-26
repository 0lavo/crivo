/** Where a changed file is named in a line of text: `from`–`to` in characters. */
export type Named = { from: number; to: number; path: string };

/** The paths of `changed` in `line`, as written: relative or from `root`, with `/` or `\`. */
export function findPaths(line: string, root: string, changed: string[]): Named[] {
  const plain = line.replaceAll("\\", "/");
  const base = `${root.replaceAll("\\", "/").replace(/\/$/, "").toLowerCase()}/`;
  const found: Named[] = [];
  // Each run of what a path may hold; a space or a bracket ends it. ponytail: a path with spaces
  // is not found, and neither is one that Claude Code cuts across two lines.
  for (const word of plain.matchAll(/[^\s()[\]{}<>"'`,;|]+/g)) {
    // A line number or the full stop of a sentence is not part of the name.
    let name = word[0].replace(/(:\d+)*[.:]*$/, "");
    const length = name.length;
    if (name.toLowerCase().startsWith(base)) name = name.slice(base.length);
    name = name.replace(/^\.\//, "");
    const path = changed.find((path) => path === name);
    if (path) found.push({ from: word.index, to: word.index + length, path });
  }
  return found;
}
