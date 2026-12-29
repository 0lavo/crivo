/** Where a changed file is named in a line of text: `from`–`to` in characters. */
export type Named = { from: number; to: number; path: string };

// What can stand right before and right after a path, besides the ends of the line.
const before = /[\s()[\]{}<>"'`,;|=@]/;
// A line number, or the punctuation of a sentence, may come first.
const after = /^(:\d+)*[.:!?…]*($|[\s()[\]{}<>"'`,;|])/;

/** The paths of `changed` in `line`, as written: relative or from `root`, with `/` or `\`. */
export function findPaths(line: string, root: string, changed: string[]): Named[] {
  const plain = line.replaceAll("\\", "/");
  const base = `${root.replaceAll("\\", "/").replace(/\/$/, "").toLowerCase()}/`;
  const found: Named[] = [];
  // Each changed file is looked for, as names hold spaces and brackets. ponytail: one that
  // Claude Code cuts across two lines is not found.
  for (const path of changed) {
    for (let at = plain.indexOf(path); at >= 0; at = plain.indexOf(path, at + 1)) {
      const to = at + path.length;
      let from = at;
      if (plain.slice(0, from).toLowerCase().endsWith(base)) from -= base.length;
      else if (plain.slice(0, from).endsWith("./")) from -= 2;
      // Otherwise it is the end of the path of another file.
      if ((from === 0 || before.test(plain[from - 1])) && after.test(plain.slice(to))) found.push({ from, to, path });
    }
  }
  return found.sort((a, b) => a.from - b.from);
}

/** A path as the list writes it, so that a line breaks between its parts. */
export function nameParts(path: string) {
  const folders = path.split("/");
  const name = folders.pop()!;
  // A dot that starts the name is part of it, not of an extension.
  const dot = name.lastIndexOf(".") > 0 ? name.lastIndexOf(".") : name.length;
  return { folders: folders.map((folder) => `${folder}/`), stem: name.slice(0, dot), extension: name.slice(dot) };
}

/** What is typed into a terminal for the files dropped on it. A Windows name holds no quote of its own. */
export const droppedText = (paths: string[]) =>
  paths.map((path) => (/[\s()&;,'^$`{}]/.test(path) ? `"${path}" ` : `${path} `)).join("");
