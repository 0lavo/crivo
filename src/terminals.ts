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

export const termId = (extra: Extra) => `term:${extra.key}`;

/** What stays chosen when a `claude` starts: a terminal still listed; all else was of the last one. */
export const chosenAfterStart = (list: Extra[], chosen: string) =>
  list.some((extra) => termId(extra) === chosen) ? chosen : "main";

/**
 * What the main Claude Code calls its conversation, from the title of its terminal: a mark and the
 * name, which "/rename" sets too. "" while it has none; `undefined` for a title that is not its own.
 */
export function conversationName(title: string) {
  const name = /^\p{So} (.+)$/u.exec(title)?.[1];
  return name === "Claude Code" ? "" : name;
}

/**
 * The key of the agent of "New" a Comment goes to, once `chosen` is on screen; nothing for Claude
 * Code itself. A shell or a report leaves it as `before`.
 */
export function talkingTo(list: Extra[], chosen: string, before: number | undefined) {
  if (chosen === "main") return;
  const extra = list.find((extra) => termId(extra) === chosen);
  return extra && extra.program !== "shell" ? extra.key : before;
}

export const renameExtra = (list: Extra[], key: number, name: string) =>
  list.map((extra) => (extra.key === key && name.trim() ? { ...extra, name: name.trim() } : extra));
