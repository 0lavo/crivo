import assert from "node:assert/strict";
import { test } from "node:test";
import { addExtra, chosenAfterStart, conversationName, renameExtra, talkingTo, termId, type Extra, type Program } from "../src/terminals.ts";

const added = (...programs: Program[]) => programs.reduce<Extra[]>(addExtra, []);
const names = (list: Extra[]) => list.map((extra) => extra.name);

test("each terminal has a name of its own, and a second Claude Code is not the first", () => {
  assert.deepEqual(names(added("shell", "shell", "claude", "codex", "claude", "shell")), [
    "Terminal",
    "Terminal 2",
    // "Claude Code" is the one the sidebar always has.
    "Claude Code 2",
    "Codex",
    "Claude Code 3",
    "Terminal 3",
  ]);
});

test("a new one takes the first free name, and a key never used before", () => {
  const two = added("shell", "shell", "shell");
  const without = two.filter((extra) => extra.name !== "Terminal 2");
  const again = addExtra(without, "shell");
  assert.deepEqual(names(again), ["Terminal", "Terminal 3", "Terminal 2"]);
  assert.equal(new Set(again.map((extra) => extra.key)).size, 3);
  // The key of the last one, once closed, is not taken up again: its terminal is another.
  const last = added("shell", "shell");
  assert.notEqual(addExtra(last.slice(0, 1), "shell")[1].key, last[1].key);
});

test("a terminal is renamed, and an empty name leaves it as it was", () => {
  const list = added("shell", "shell");
  const renamed = renameExtra(list, list[1].key, "  dev server ");
  assert.deepEqual(names(renamed), ["Terminal", "dev server"]);
  assert.deepEqual(names(renameExtra(renamed, list[1].key, "   ")), ["Terminal", "dev server"]);
});

test("Claude Code starting leaves a chosen terminal on screen", () => {
  const list = addExtra([], "shell");
  assert.equal(chosenAfterStart(list, termId(list[0])), termId(list[0]));
  // A subagent of the last Claude Code, or a terminal that is no longer listed.
  assert.equal(chosenAfterStart(list, "a1b2"), "main");
  assert.equal(chosenAfterStart([], termId(list[0])), "main");
});

// The titles Claude Code 2.1 gave its terminal under ConPTY.
test("the conversation's name is read from the title Claude Code gives its terminal", () => {
  assert.equal(conversationName("✳ novo design"), "novo design");
  assert.equal(conversationName("◑ Planeamento de bolo de cenoura"), "Planeamento de bolo de cenoura");
  // No name yet: its own title again, as after "/clear".
  assert.equal(conversationName("✳ Claude Code"), "");
  // Set while it starts, not by it: whatever name there is stays.
  for (const other of ["C:\\Users\\x\\.local\\bin\\claude.exe", "claude", "Claude Code"]) {
    assert.equal(conversationName(other), undefined);
  }
});

test("a Comment goes to the agent last on screen", () => {
  const [codex, shell] = added("codex", "shell");
  assert.equal(talkingTo([codex, shell], termId(codex), undefined), codex.key);
  // A shell takes none, and a report is read for the agent already in use.
  assert.equal(talkingTo([codex, shell], termId(shell), codex.key), codex.key);
  assert.equal(talkingTo([codex, shell], "a1b2", codex.key), codex.key);
  // Back on screen by whatever way: Alt+S, or closing a shell.
  assert.equal(talkingTo([codex, shell], "main", codex.key), undefined);
});
