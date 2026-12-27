import assert from "node:assert/strict";
import { test } from "node:test";
import { loadSettings, saveSettings } from "../src/settings.ts";

function storage(kept: string | null = null) {
  return { getItem: () => kept, setItem: (_: string, value: string) => void (kept = value), removeItem: () => {} };
}

const usual = { codeSize: 14, terminalSize: 14, tabWidth: 4, flash: true, sound: false };

test("with nothing kept, everything is as it has always been", () => {
  assert.deepEqual(loadSettings(storage()), usual);
});

test("what was chosen is kept", () => {
  const kept = storage();
  const chosen = { codeSize: 16, terminalSize: 12, tabWidth: 2, flash: false, sound: true };
  saveSettings(kept, chosen);
  assert.deepEqual(loadSettings(kept), chosen);
});

test("what Crivo does not offer is the usual instead, and the rest stays", () => {
  const spoilt = JSON.stringify({ codeSize: 90, terminalSize: "16", tabWidth: 3, flash: "no", sound: true });
  assert.deepEqual(loadSettings(storage(spoilt)), { ...usual, sound: true });
  for (const kept of ["not JSON", "null", "[]", "7"]) assert.deepEqual(loadSettings(storage(kept)), usual);
});
