import assert from "node:assert/strict";
import { test } from "node:test";
import xterm from "@xterm/xterm";
import { ignoreLinks } from "../src/links.ts";

test("a link written in the terminal is only text: nothing of xterm's gets to open it", async () => {
  const terminal = new xterm.Terminal({ allowProposedApi: true });
  const reached: string[] = [];
  // Stands where xterm's own handling of links is: registered before, it is asked after.
  terminal.parser.registerOscHandler(8, (data) => (reached.push(data), true));
  ignoreLinks(terminal);
  await new Promise<void>((done) => terminal.write("\x1b]8;;https://example.com\x07here\x1b]8;;\x07", done));
  assert.deepEqual(reached, []);
  assert.equal(terminal.buffer.active.getLine(0)!.translateToString(true), "here");
});
