/** Asks every few seconds whether the repository still looks as it did when it was read. */
export function watch(options: {
  baseline: string;
  state: () => Promise<string>;
  paused: () => Promise<boolean>;
  changed: () => void;
  every?: number;
}): () => void {
  const { baseline, state, paused, changed, every = 5000 } = options;
  let stopped = false;
  let next: ReturnType<typeof setTimeout>;
  const check = async () => {
    try {
      const differs = !(await paused()) && (await state()) !== baseline;
      if (stopped) return;
      if (differs) return changed();
    } catch {
      // A check that fails says nothing: the next one may work.
    }
    if (!stopped) next = setTimeout(check, every);
  };
  next = setTimeout(check, every);
  return () => {
    stopped = true;
    clearTimeout(next);
  };
}
