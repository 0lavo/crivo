export type Theme = "system" | "dark" | "light";

export function loadTheme(): Theme {
  const held = localStorage.getItem("theme");
  return held === "dark" || held === "light" ? held : "system";
}

/** The colours follow `color-scheme`, which app.css takes from this attribute. */
export function applyTheme(theme: Theme) {
  localStorage.setItem("theme", theme);
  document.documentElement.dataset.theme = theme;
}

export const accents = ["grain", "sky", "mint", "warm"] as const;
export type Accent = (typeof accents)[number];

export function loadAccent(): Accent {
  const held = localStorage.getItem("accent");
  return accents.find((accent) => accent === held) ?? "grain";
}

/** app.css takes the accent from this attribute, as it takes the theme. */
export function applyAccent(accent: Accent) {
  localStorage.setItem("accent", accent);
  document.documentElement.dataset.accent = accent;
}
