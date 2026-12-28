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
