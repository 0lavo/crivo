import assert from "node:assert/strict";
import { test } from "node:test";
import { openInstead } from "../src/open.ts";

test("a folder that fails to open leaves the open project as it was", async () => {
  let open: string | undefined = "the project that was open";
  const failed = await openInstead(
    () => Promise.reject("not a Git repository"),
    () => (open = undefined),
    (opened) => (open = opened),
  );
  assert.equal(open, "the project that was open");
  assert.equal(failed, "not a Git repository");
});

test("what is open is given up only for what was read", async () => {
  const done: string[] = [];
  const failed = await openInstead(
    async () => (done.push("read"), "another"),
    () => done.push("give up"),
    (opened) => done.push(`show ${opened}`),
  );
  assert.deepEqual(done, ["read", "give up", "show another"]);
  assert.equal(failed, "");
});

test("saying no keeps what is open", async () => {
  const shown: string[] = [];
  await openInstead(async () => "another", async () => false, (opened) => shown.push(opened));
  assert.deepEqual(shown, []);
});
