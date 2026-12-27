import assert from "node:assert/strict";
import { test } from "node:test";
import { confirm } from "../src/confirm.ts";

/** A dialog that keeps the last answer when it is closed without one, as `requestClose()` does. */
function dialog() {
  let close = () => {};
  return {
    returnValue: "",
    open: false,
    showModal() {
      this.open = true;
    },
    addEventListener: (_type: string, listener: () => void) => (close = listener),
    press(value?: string) {
      if (value) this.returnValue = value;
      this.open = false;
      close();
    },
  };
}

test("only the yes button says yes: an earlier yes does not answer for Escape", async () => {
  const shown = dialog();
  const first = confirm(shown);
  shown.press("yes");
  assert.equal(await first, true);
  const second = confirm(shown);
  shown.press();
  assert.equal(await second, false);
});

test("one question at a time: a second one is a no and does not take the place of the first", async () => {
  const shown = dialog();
  const written: string[] = [];
  const first = confirm(shown, async () => written.push("close?"));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(await confirm(shown, async () => written.push("open another?")), false);
  assert.deepEqual(written, ["close?"]);
  shown.press("yes");
  assert.equal(await first, true);
});
