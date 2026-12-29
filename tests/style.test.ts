import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (file: string) => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");

// The narrow Diff map moves every dot with a rule that weighs less than this one.
test("the reviewed dot sets no place of its own, so that it stays on the line when the map is narrow", () => {
  const rule = read("App.svelte").split("  li.reviewed::after {")[1].split("}")[0];
  assert.doesNotMatch(rule, /\b(top|left|width|height):/);
});

// `.primary:focus-visible` weighs the same as the global rule, which comes later and wins.
test("the rule that draws the focus outside the main button outweighs the global one", () => {
  assert.match(read("app.css"), /^button\.primary:focus-visible \{\s+outline-offset: 2px;/m);
});

test("Settings keeps to the type scale of the design", () => {
  const sizes = [...read("Settings.svelte").matchAll(/font-size: (\d+)px/g)].map((found) => Number(found[1]));
  assert.deepEqual(sizes.filter((size) => ![11, 13, 14, 15, 17, 26, 38].includes(size)), []);
});

// CodeMirror marks the caret's line in every margin, in its own light blue.
test("no margin of the code keeps a colour of its own on the line of the caret", () => {
  assert.match(read("app.css"), /^\.cm-editor \.cm-gutter \.cm-activeLineGutter \{\s+background: transparent;/m);
});
