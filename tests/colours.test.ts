import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const css = readFileSync(new URL("../src/app.css", import.meta.url), "utf8");

/** The declarations of the rule that starts with `selector`. */
const rule = (selector: string) => css.split(`${selector} {`)[1]?.split("}")[0] ?? "";

/** A colour of `:root` in one theme. */
function colour(name: string, theme: "dark" | "light") {
  const value = new RegExp(`--${name}: light-dark\\((.+), (.+)\\);`).exec(rule(":root"));
  return value?.[theme === "light" ? 1 : 2] ?? "";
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

test("the accent is the white of light in the dark theme, and the dark of before in the light one", () => {
  for (const [theme, main, text] of [["dark", "#ffffff", "#0f1012"], ["light", "#1b1d20", "#ffffff"]] as const) {
    assert.equal(colour("accent", theme), main, theme);
    assert.equal(colour("accent-text", theme), text, theme);
    assert.ok(contrast(main, text) >= 4.5, theme);
  }
});

test("the Windows icon has its lit holes in the white of light", () => {
  for (const file of ["icon.svg", "icon-small.svg"]) {
    const svg = readFileSync(new URL(`../src-tauri/icons/${file}`, import.meta.url), "utf8");
    assert.equal(svg.match(/fill="#ffffff"/g)?.length, 7, file);
  }
});
