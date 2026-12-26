import type { Terminal } from "@xterm/xterm";

/** Links written as such in the terminal (OSC 8) are left as text: xterm would ask and open a page. */
export function ignoreLinks(terminal: Pick<Terminal, "parser">) {
  // Handled here: xterm's own handler, registered before, is not reached.
  terminal.parser.registerOscHandler(8, () => true);
}
