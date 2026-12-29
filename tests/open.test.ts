import assert from "node:assert/strict";
import { test } from "node:test";
import { askingToTrust, openInstead } from "../src/open.ts";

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

const refusal = "This repository's own Git settings run a program when it is read:\nfilter.p.clean sh x\n\nC:/copied";

/** A repository that is read only once trusted, and what was asked and trusted. */
function copied(answer: boolean) {
  const seen: string[] = [];
  let trusted = false;
  const result = askingToTrust(
    async () => {
      if (!trusted) throw refusal;
      return "read";
    },
    async (question) => (seen.push(`asked ${question}`), answer),
    async (asked) => ((trusted = true), seen.push(`trusted ${asked}`)),
  );
  return { result, seen };
}

test("a repository that runs programs of its own is read only after a yes", async () => {
  const yes = copied(true);
  assert.equal(await yes.result, "read");
  assert.deepEqual(yes.seen, [`asked ${refusal}`, `trusted ${refusal}`]);

  const no = copied(false);
  await assert.rejects(no.result, (reason) => reason === refusal);
  assert.deepEqual(no.seen, [`asked ${refusal}`]);
});

test("any other failure to read is not a question", async () => {
  const never = () => assert.fail("asked");
  await assert.rejects(askingToTrust(async () => Promise.reject("not a Git repository"), never, never));
});
