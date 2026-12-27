/** What "New" opens: PowerShell or an agent, each in a terminal of its own. */
export type Program = "shell" | "claude" | "codex";

/** One of them, listed in the sidebar. `open` while its program runs. */
export type Extra = { key: number; program: Program; name: string; open: boolean };

const titles: Record<Program, string> = { shell: "Terminal", claude: "Claude Code", codex: "Codex" };

let keys = 0;

export function addExtra(list: Extra[], program: Program): Extra[] {
  const title = titles[program];
  // "Claude Code" is taken by the one that is always there.
  const taken = new Set(["Claude Code", ...list.map((extra) => extra.name)]);
  let name = title;
  for (let i = 2; taken.has(name); i++) name = `${title} ${i}`;
  return [...list, { key: ++keys, program, name, open: true }];
}

export const renameExtra = (list: Extra[], key: number, name: string) =>
  list.map((extra) => (extra.key === key && name.trim() ? { ...extra, name: name.trim() } : extra));
