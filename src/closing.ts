/** What ends the agent: closing Crivo, closing the project or opening another folder. */
export type Leaving = "window" | "project" | "folder";

const ways: Record<Leaving, [ends: string, yes: string]> = {
  window: ["Closing Crivo", "End it and close"],
  project: ["Closing the project", "End it and close"],
  folder: ["Opening another folder", "End it and open"],
};

/**
 * What to ask before ending what runs, or `null` to go ahead. Whenever Claude Code is open: even
 * idle, its box may hold text not yet sent.
 */
export function closingQuestion(running: boolean, leaving: Leaving, name: string) {
  if (!running) return null;
  const [ends, yes] = ways[leaving];
  return { text: `Claude Code is open in ${name}. ${ends} ends it, and what was typed and not sent is lost.`, yes };
}
