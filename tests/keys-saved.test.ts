import assert from "node:assert/strict";
import { test } from "node:test";
import { blockKeys } from "../src/blocks.ts";
import { readDiff } from "../src/diff.ts";

// The keys the Reviewed marks are saved under: a change here would lose what was reviewed.
// Each: name, old file, Git's hunks, the file's version and the keys.
const saved: [string, string, string, string, string[]][] = [
  ["in the middle","one\ntwo\nthree\nb\nfour\nfive\nsix\n","@@ -4 +4 @@\n-b\n+B\n","",["1ms9pseu27m:0/1@1855v17u2kn"]],
  ["at the end","a\nb\n","@@ -2 +2 @@\n-b\n+B\n","",["1ms9pseu27m:0/1@1cvxi6fy5em"]],
  ["no line break at the end","a\nb","@@ -2 +2 @@\n-b\n\\ No newline at end of file\n+B\n\\ No newline at end of file\n","",["1ms9pseu27m:0/1@1cvxi6fy5em"]],
  ["a new file","","@@ -0,0 +1,2 @@\n+a\n+b\n","",["1cyp6km3phu:0/1@1ul6setsxfe"]],
  ["a deleted file","a\nb\n","@@ -1,2 +0,0 @@\n-a\n-b\n","",["22kv3ktcr8o:0/1@1ul6setsxfe"]],
  ["CRLF","a\r\nb\r\nc\r\n","@@ -2 +2 @@\n-b\r\n+B\r\n","",["1ms9pseu27m:0/1@1q8usa6yzzl"]],
  ["empty last lines","a\n\n\n","@@ -1 +1 @@\n-a\n+A\n","",["1xgfswvwnow:0/1@2ablzb0x8jl"]],
  ["two blocks","x\nm\nx\n","@@ -1,3 +1,3 @@\n-x\n+y\n m\n-x\n+y\n","",["2fiaakkodev:0/1@1y56fhb6zng","2fiaakkodev:0/1@3j5oxb4qwk"]],
  ["not UTF-8","a\nb\n","@@ -2 +2 @@\n-b\n+caf�\n","v1",["28iscp9s2wr:0/1@1cvxi6fy5em#v1"]],
];

test("the Block keys are the ones already saved", () => {
  for (const [name, old, patch, version, keys] of saved) {
    assert.deepEqual(blockKeys(readDiff(old, patch), version), keys, name);
  }
});
