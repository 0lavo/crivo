/** A run of changed lines: indexes from 0, end excluded. `A` is the old file, `B` the new one. */
export type Change = { fromA: number; toA: number; fromB: number; toB: number };

const lines = (text: string) => (text === "" ? [] : text.replace(/\n$/, "").split("\n"));

/** The new file, built from the old one and Git's hunks, and the lines the hunks changed. */
export function readDiff(old: string, patch: string) {
  const before = lines(old);
  const after: string[] = [];
  const changes: Change[] = [];
  // The next line of the old file not yet dealt with.
  let next = 0;
  const change = () => {
    const last = changes.at(-1);
    if (last && last.toA === next && last.toB === after.length) return last;
    const started = { fromA: next, toA: next, fromB: after.length, toB: after.length };
    changes.push(started);
    return started;
  };

  for (const line of lines(patch)) {
    const header = line.match(/^@@ -(\d+)(?:,(\d+))? /);
    if (header) {
      // With a count of 0, Git gives the line before.
      const start = Number(header[1]) - (header[2] === "0" ? 0 : 1);
      while (next < start) after.push(before[next++]);
    } else if (line.startsWith("-")) {
      const current = change();
      current.toA = ++next;
    } else if (line.startsWith("+")) {
      const current = change();
      after.push(line.slice(1));
      current.toB = after.length;
    } else if (line.startsWith(" ")) {
      after.push(before[next++]);
    }
  }
  while (next < before.length) after.push(before[next++]);

  const newText = after.join("\n") + (old.endsWith("\n") || old === "" ? "\n" : "");
  return { newText: after.length ? newText : "", changes };
}
