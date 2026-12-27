/** What ends what runs: closing Crivo, the project or one terminal, or opening another folder. */
export type Leaving = "window" | "project" | "folder" | "terminal";

const ways: Record<Leaving, [ends: string, then: string]> = {
  window: ["Closing Crivo", "close"],
  project: ["Closing the project", "close"],
  folder: ["Opening another folder", "open"],
  terminal: ["Closing it", "close"],
};

/**
 * What to ask before ending what runs, or `null` to go ahead. `lost` names it: an agent that is open,
 * even idle, as its box may hold text not yet sent, or a terminal with a command running.
 */
export function closingQuestion(lost: string[], leaving: Leaving, name: string) {
  if (!lost.length) return null;
  const [ends, then] = ways[leaving];
  const one = lost.length === 1;
  const all = one ? lost[0] : `${lost.slice(0, -1).join(", ")} and ${lost.at(-1)}`;
  const them = one ? "it" : "them";
  return {
    text: `${all} ${one ? "is" : "are"} open in ${name}. ${ends} ends ${them} and the programs started from ${them}, and what was typed and not sent is lost.`,
    yes: `End ${them} and ${then}`,
  };
}
