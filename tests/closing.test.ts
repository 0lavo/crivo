import assert from "node:assert/strict";
import { test } from "node:test";
import { closingQuestion, type Leaving } from "../src/closing.ts";

const ways: Leaving[] = ["window", "project", "folder"];

test("with Claude Code open, every way of ending it asks first, whatever it is doing", () => {
  for (const leaving of ways) {
    const question = closingQuestion(true, leaving, "pantry");
    assert.match(question!.text, /^Claude Code is open in pantry\..*typed and not sent is lost\.$/, leaving);
    assert.match(question!.yes, /^End it and /, leaving);
  }
});

test("with nothing open it does not ask", () => {
  for (const leaving of ways) assert.equal(closingQuestion(false, leaving, "pantry"), null, leaving);
});
