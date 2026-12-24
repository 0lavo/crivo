/** `.crivo/revisao.md`: the Plan and the Diff map that the Agent writes. The format is in CLAUDE.md. */
export type Entry = { path: string; reason: string };
export type Plan = { sections: { title: string; body: string }[]; entries: Entry[] };

export function readPlan(text: string, branch: string): Plan {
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
    for (const line of body.split("\n")) {
      const entry = line.match(/^\d+\.\s+`([^`]+)`\s*:\s*(.*)$/);
      const last = plan.entries.at(-1);
      if (entry) plan.entries.push({ path: entry[1], reason: entry[2].trim() });
      // An indented line carries on the reason above it.
      else if (last && /^\s+\S/.test(line)) last.reason += ` ${line.trim()}`;
    }
  }
  return plan;
}
