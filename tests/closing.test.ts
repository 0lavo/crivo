import assert from "node:assert/strict";
import { test } from "node:test";
import { closingQuestion, type Leaving } from "../src/closing.ts";

const ways: Leaving[] = ["window", "project", "folder"];

test("with Claude Code open, every way of ending it asks first, whatever it is doing", () => {
  for (const leaving of ways) {
    const question = closingQuestion(["Claude Code"], leaving, "pantry");
    assert.match(question!.text, /^Claude Code is open in pantry\..* ends it and the programs started from it, .*typed and not sent is lost\.$/, leaving);
    assert.match(question!.yes, /^End it and /, leaving);
  }
});

test("with nothing open it does not ask", () => {
  for (const leaving of ways) assert.equal(closingQuestion([], leaving, "pantry"), null, leaving);
});

test("it names all that would end", () => {
  const question = closingQuestion(["Claude Code", "Codex", "Terminal (running a command)"], "project", "pantry")!;
  assert.equal(
    question.text,
    "Claude Code, Codex and Terminal (running a command) are open in pantry. Closing the project ends them and the programs started from them, and what was typed and not sent is lost.",
  );
  assert.equal(question.yes, "End them and close");
});

test("closing one terminal asks about that one", () => {
  const question = closingQuestion(["Codex"], "terminal", "pantry")!;
  assert.equal(question.text, "Codex is open in pantry. Closing it ends it and the programs started from it, and what was typed and not sent is lost.");
  assert.equal(question.yes, "End it and close");
});
