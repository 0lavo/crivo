/** How far under the top a heading already counts as reached. */
const REACHED = 40;

/** The section being read, from where each heading is under the top of what is seen. `atEnd`: the
    page was scrolled to its end, where a short last section never reaches the top. */
export function currentSection(tops: number[], atEnd: boolean) {
  if (atEnd) return tops.length - 1;
  return Math.max(0, tops.findLastIndex((top) => top <= REACHED));
}

/** How far to scroll a list `height` high so that the item at `top` shows: as little as it takes. */
export const inSight = (scroll: number, height: number, top: number, size: number) =>
  Math.min(top, Math.max(scroll, top + size - height));
