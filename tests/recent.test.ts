import assert from "node:assert/strict";
import { test } from "node:test";
import { ago, forget, loadRecent, remember } from "../src/recent.ts";

/** The part of the browser's `localStorage` that the list uses. */
function storage(held: string | null = null) {
  return {
    getItem: () => held,
    setItem: (_key: string, value: string) => void (held = value),
  };
}

test("the last project opened comes first, once, and only eight are kept", () => {
  const store = storage();
  for (let i = 1; i <= 9; i++) remember(store, { root: `C:/dev/p${i}`, branch: "main", at: i });
  remember(store, { root: "C:/dev/p5", branch: "feat/x", at: 10 });

  const list = loadRecent(store);

  assert.deepEqual(
    list.map((p) => p.root.slice(7)),
    ["p5", "p9", "p8", "p7", "p6", "p4", "p3", "p2"],
  );
  assert.equal(list[0].branch, "feat/x");
});

test("a project can be taken off the list", () => {
  const store = storage();
  remember(store, { root: "C:/a", branch: "main", at: 1 });
  remember(store, { root: "C:/b", branch: "main", at: 2 });

  assert.deepEqual(forget(store, "C:/a").map((p) => p.root), ["C:/b"]);
  assert.deepEqual(loadRecent(store).map((p) => p.root), ["C:/b"]);
});

test("a storage that holds something else counts as no recent projects", () => {
  for (const held of ["not json", "null", "{}", '["text", {"root": 1}]']) {
    assert.deepEqual(loadRecent(storage(held)), [], held);
  }
});

test("how long ago, the way it is said", () => {
  // Saturday 26 December 2026, 15:00, local time.
  const now = new Date(2026, 11, 26, 15, 0).getTime();
  const at = (...date: [number, number, number, number?, number?]) => ago(new Date(...date).getTime(), now);

  assert.equal(at(2026, 11, 26, 14, 59), "1 minute ago");
  assert.equal(ago(now - 20_000, now), "just now");
  assert.equal(at(2026, 11, 26, 14, 15), "45 minutes ago");
  assert.equal(at(2026, 11, 26, 13, 0), "2 hours ago");
  assert.equal(at(2026, 11, 25, 23, 0), "yesterday");
  assert.equal(at(2026, 11, 21, 9, 0), "Monday");
  assert.equal(at(2026, 11, 19, 9, 0), "Dec 19");
  assert.equal(at(2025, 0, 5, 9, 0), "Jan 5, 2025");
});
