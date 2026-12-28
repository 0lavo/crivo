/** How formatted Markdown looks: chosen under "Aa", one value for every place that shows it. */
export type Look = { size: number; width: keyof typeof widths; font: keyof typeof fonts };

/** Of the usual 16 px letters, in percent. */
export const sizes = [70, 80, 90, 100, 110, 125, 150, 175, 200];
/** The column in px at 100%; `full` takes what there is. */
export const widths = { narrow: 720, medium: 1000, full: 0 };
export const fonts = {
  sans: '-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif',
  serif: '"Source Serif 4", serif',
};

export const usual: Look = { size: 100, width: "medium", font: "sans" };

type Kept = Pick<Storage, "getItem" | "setItem">;

export function loadLook(storage: Kept): Look {
  let kept: Partial<Record<keyof Look, unknown>> = {};
  try {
    kept = JSON.parse(storage.getItem("look") ?? "{}") ?? {};
  } catch {
    // Not what Crivo wrote: the usual ones.
  }
  const named = <T extends object>(key: unknown, among: T, or: keyof T) =>
    typeof key === "string" && Object.hasOwn(among, key) ? (key as keyof T) : or;
  return {
    size: sizes.includes(kept.size as number) ? (kept.size as number) : usual.size,
    width: named(kept.width, widths, usual.width),
    font: named(kept.font, fonts, usual.font),
  };
}

export const saveLook = (storage: Kept, look: Look) => storage.setItem("look", JSON.stringify(look));

export const stepSize = (size: number, by: 1 | -1) =>
  sizes[Math.min(Math.max(sizes.indexOf(size) + by, 0), sizes.length - 1)];

/** The column grows with the letters, so that a line holds as many. */
export const lookStyles = ({ size, width, font }: Look) => ({
  "--text-zoom": `${size / 100}`,
  "--text-width": widths[width] ? `${Math.round((widths[width] * size) / 100)}px` : "none",
  "--text-font": fonts[font],
});
