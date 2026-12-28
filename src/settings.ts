/** What the person can change in "Settings", beside the theme and the automatic plan. */
export type Settings = {
  codeSize: number;
  terminalSize: number;
  tabWidth: number;
  /** When an agent needs them and Crivo is not in front. */
  flash: boolean;
  /** Vim motions to move about. */
  vim: boolean;
};

export const sizes = [12, 13, 14, 15, 16, 17, 18];
export const tabWidths = [2, 4, 8];

const usual: Settings = { codeSize: 14, terminalSize: 14, tabWidth: 4, flash: true, vim: false };

type Kept = Pick<Storage, "getItem" | "setItem">;

export function loadSettings(storage: Kept): Settings {
  let kept: Partial<Record<keyof Settings, unknown>> = {};
  try {
    kept = JSON.parse(storage.getItem("settings") ?? "{}") ?? {};
  } catch {
    // Not what Crivo wrote: the usual ones.
  }
  const one = (value: unknown, among: number[], or: number) => (among.includes(value as number) ? (value as number) : or);
  const yes = (value: unknown, or: boolean) => (typeof value === "boolean" ? value : or);
  return {
    codeSize: one(kept.codeSize, sizes, usual.codeSize),
    terminalSize: one(kept.terminalSize, sizes, usual.terminalSize),
    tabWidth: one(kept.tabWidth, tabWidths, usual.tabWidth),
    flash: yes(kept.flash, usual.flash),
    vim: yes(kept.vim, usual.vim),
  };
}

export const saveSettings = (storage: Kept, settings: Settings) =>
  storage.setItem("settings", JSON.stringify(settings));
