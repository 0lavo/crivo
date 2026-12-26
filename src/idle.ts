/** A full collection once nothing has happened for `quiet` ms, at least `gap` ms after the last. */
export function idleCollector(collect: () => void, quiet = 2000, gap = 15000) {
  let last = -Infinity;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** To be called at each sign of life. */
  return () => {
    clearTimeout(timer);
    timer = setTimeout(
      () => {
        last = Date.now();
        collect();
      },
      Math.max(quiet, last + gap - Date.now()),
    );
  };
}

// The page leaves most of what it throws away uncollected while the computer has memory to spare
// (ADR 0006). `gc` is there only with `--expose-gc` (tauri.conf.json); without it nothing is done.
const gc = (globalThis as { gc?: () => void }).gc;
export const busy = gc ? idleCollector(gc) : () => {};
