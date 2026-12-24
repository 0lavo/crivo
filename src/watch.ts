/** Asks every few seconds whether the repository still looks as it did when it was read. */
export function watch(options: {
  baseline: string;
  state: () => Promise<string>;
  paused: () => Promise<boolean>;
  changed: () => void;
  every?: number;
}): void {
  const { baseline, state, paused, changed, every = 5000 } = options;
  const check = async () => {
    try {
      if (!(await paused()) && (await state()) !== baseline) return changed();
    } catch {
      // A check that fails says nothing: the next one may work.
    }
    setTimeout(check, every);
  };
  setTimeout(check, every);
}
