/** `.crivo/revisao.md`: the Plan and the Diff map that the Agent writes. The format is in CLAUDE.md. */
export type Entry = { path: string; reason: string };
export type Plan = { sections: { title: string; body: string }[]; entries: Entry[] };

const wrongFormat = { problem: ".crivo/revisao.md is not in the expected format." };

export function readPlan(text: string | null, branch: string): Plan | { problem: string } {
  if (text === null) return { problem: "There is no .crivo/revisao.md." };
  // As Windows editors save it: with a byte order mark and CRLF.
  text = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const front = text.match(/^---\n([\s\S]*?)\n---\n/);
  const written = front?.[1].match(/^branch:\s*["']?(.+?)["']?\s*$/m)?.[1];
  if (!written) return wrongFormat;
  if (written !== branch) {
    return { problem: `The plan in .crivo/revisao.md is for the branch "${written}".` };
  }
  const plan: Plan = { sections: [], entries: [] };
  // The text before the first "## " is the front matter.
  for (const part of text.split(/^## /m).slice(1)) {
    const end = part.indexOf("\n");
    const title = part.slice(0, end).trim();
    const body = part.slice(end + 1).trim();
    if (title !== "Diff map") {
      plan.sections.push({ title, body });
      continue;
    }
    // The entries named by the line being read: an indented line carries their reason on.
    let named: Entry[] = [];
    for (const line of body.split("\n")) {
      // "1. `path`: reason", or several paths before the colon.
      const entry = line.match(/^\d+\.\s+(`[^`]+`(?:[^`:]*`[^`]+`)*)\s*:\s*(.*)$/);
      if (entry) {
        named = [...entry[1].matchAll(/`([^`]+)`/g)].map(([, path]) => ({
          path: path.replaceAll("\\", "/").replace(/^\.\//, ""),
          reason: entry[2].trim(),
        }));
        plan.entries.push(...named);
      } else if (/^\s+\S/.test(line)) {
        for (const above of named) above.reason += ` ${line.trim()}`;
      }
    }
    // A map with text but not one entry: better said than shown as "off the map".
    if (body && plan.entries.length === 0) return wrongFormat;
  }
  return plan.sections.length || plan.entries.length ? plan : wrongFormat;
}

/** The files in the order to read them. Those the map leaves out keep their order, with no reason. */
export function orderByMap<T extends { path: string }>(files: T[], entries: Entry[]) {
  const left = new Map(files.map((file) => [file.path, file]));
  const mapped: { file: T; reason: string | null }[] = [];
  for (const { path, reason } of entries) {
    const file = left.get(path);
    // No change there, or already listed.
    if (!file) continue;
    mapped.push({ file, reason });
    left.delete(path);
  }
  return [...mapped, ...[...left.values()].map((file) => ({ file, reason: null }))];
}
