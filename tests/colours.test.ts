import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const css = readFileSync(new URL("../src/app.css", import.meta.url), "utf8");

/** The declarations of the rule that starts with `selector`. */
const rule = (selector: string) => css.split(`${selector} {`)[1]?.split("}")[0] ?? "";

/** A colour as the accent's rule leaves it in one theme: its own, or else the one of `:root`. */
function colour(name: string, theme: "dark" | "light", accent = "grain") {
  const of = (block: string) => new RegExp(`--${name}: ([^;]+);`).exec(block)?.[1];
  const value = (accent !== "grain" && of(rule(`:root[data-accent="${accent}"]`))) || of(rule(":root")) || "";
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

test("each accent has its colour and the text of its button, readable in both themes", () => {
  const expected = [
    ["grain", "dark", "#ffd65c", "#0f1012"],
    ["grain", "light", "#ffd65c", "#0f1012"],
    ["sky", "dark", "#3c9fdf", "#0f1012"],
    ["sky", "light", "#3c9fdf", "#0f1012"],
    ["mint", "dark", "#21af85", "#0f1012"],
    ["mint", "light", "#21af85", "#0f1012"],
    ["warm", "dark", "#ede6de", "#0f1012"],
    ["warm", "light", "#2e2823", "#ede6de"],
  ] as const;
  for (const [accent, theme, main, text] of expected) {
    assert.equal(colour("accent", theme, accent), main, `${accent} ${theme}`);
    assert.equal(colour("accent-text", theme, accent), text, `${accent} ${theme}`);
    assert.ok(contrast(main, text) >= 4.5, `${accent} ${theme}`);
  }
});

test("in the light theme the pale accents have an edge, and the others none", () => {
  for (const accent of ["grain", "sky", "mint"]) {
    assert.equal(colour("accent-edge", "light", accent), "#565b62", accent);
    assert.equal(colour("accent-edge", "dark", accent), "transparent", accent);
  }
  assert.equal(colour("accent-edge", "light", "warm"), "transparent");
});

test("in the dark theme the strings are apart from Grain and still readable", () => {
  assert.equal(colour("literal", "dark"), "#cbb99b");
  for (const background of ["sheet", "added", "removed"]) {
    assert.ok(contrast(colour("literal", "dark"), colour(background, "dark")) >= 4.5, background);
  }
});

test("the Windows icon has its lit holes in Grain, on the same background", () => {
  for (const [file, lit] of [["icon.svg", 7], ["icon-small.svg", 7]] as const) {
    const svg = readFileSync(new URL(`../src-tauri/icons/${file}`, import.meta.url), "utf8");
    assert.equal(svg.match(/fill="#ffd65c"/g)?.length, lit, file);
    assert.match(svg, /<rect[^>]* rx="56" fill="#0a0b0d"/, file);
  }
});
