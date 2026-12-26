import assert from "node:assert/strict";
import { test } from "node:test";
import { confirm } from "../src/confirm.ts";

/** A dialog that keeps the last answer when it is closed without one, as `requestClose()` does. */
function dialog() {
  let close = () => {};
  return {
    returnValue: "",
    showModal() {},
    addEventListener: (_type: string, listener: () => void) => (close = listener),
    press(value?: string) {
      if (value) this.returnValue = value;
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
