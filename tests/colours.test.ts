import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const css = readFileSync(new URL("../src/app.css", import.meta.url), "utf8");

/** The declarations of the rule that starts with `selector`. */
const rule = (selector: string) => css.split(`${selector} {`)[1]?.split("}")[0] ?? "";

/** A colour as the accent's rule leaves it in one theme: its own, or else the one of `:root`. */
function colour(name: string, theme: "dark" | "light", accent = "light") {
  const of = (block: string) => new RegExp(`--${name}: ([^;]+);`).exec(block)?.[1];
  const value = (accent !== "light" && of(rule(`:root[data-accent="${accent}"]`))) || of(rule(":root")) || "";
  const both = /^light-dark\((.+), (.+)\)$/.exec(value);
  return both ? both[theme === "light" ? 1 : 2] : value;
}

function contrast(a: string, b: string) {
  const light = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  };
  const [high, low] = [light(a), light(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

test("the two whites of light in the dark theme, and the light theme as before", () => {
  const expected = [
    ["light", "dark", "#ffffff", "#0f1012"],
    ["light", "light", "#1b1d20", "#ffffff"],
    ["warm", "dark", "#fff3d6", "#0f1012"],
    ["warm", "light", "#1b1d20", "#ffffff"],
  ] as const;
  for (const [accent, theme, main, text] of expected) {
    assert.equal(colour("accent", theme, accent), main, `${accent} ${theme}`);
    assert.equal(colour("accent-text", theme, accent), text, `${accent} ${theme}`);
    assert.ok(contrast(main, text) >= 4.5, `${accent} ${theme}`);
  }
});

test("the Windows icon has its lit holes in the white of light", () => {
  for (const file of ["icon.svg", "icon-small.svg"]) {
    const svg = readFileSync(new URL(`../src-tauri/icons/${file}`, import.meta.url), "utf8");
    assert.equal(svg.match(/fill="#ffffff"/g)?.length, 7, file);
  }
});
