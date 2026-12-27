/** A run of changed lines: indexes from 0, end excluded. `A` is the old file, `B` the new one. */
export type Change = { fromA: number; toA: number; fromB: number; toB: number };

/** The lines of a text, without their breaks, CRLF or LF. The one place that splits it. */
export const lines = (text: string) =>
  text === "" ? [] : text.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n");

/** The new file, built from the old one and Git's hunks, and the lines the hunks changed. */
export function readDiff(oldFile: string, patch: string) {
  const before = lines(oldFile);
  const after: string[] = [];
  const changes: Change[] = [];
  // The next line of the old file not yet dealt with.
  let next = 0;
  // Git marks a line that has no line break after it; only the new file's matters.
  let marked = false;
  let previous = "";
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
    } else if (line.startsWith("\\")) {
      marked ||= previous !== "-";
    }
    previous = line.charAt(0);
  }
  // Hunks that stop before the end leave the last line as it was in the old file.
  const reachedEnd = patch !== "" && next === before.length;
  const ends = reachedEnd ? !marked : oldFile.endsWith("\n");
  while (next < before.length) after.push(before[next++]);

  const newText = after.join("\n") + (ends && after.length ? "\n" : "");
  return { newText, oldLines: before, newLines: after, changes };
}
