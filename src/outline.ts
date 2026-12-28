/** How far under the top a heading already counts as reached. */
const REACHED = 40;

/** The section being read, from where each heading is under the top of what is seen. `atEnd`: the
    page was scrolled to its end, where a short last section never reaches the top. */
export function currentSection(tops: number[], atEnd: boolean) {
  if (atEnd) return tops.length - 1;
  return Math.max(0, tops.findLastIndex((top) => top <= REACHED));
}
