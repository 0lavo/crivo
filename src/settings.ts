/** What the person can change in "Settings", beside the theme and the automatic plan. */
export type Settings = {
  codeSize: number;
  terminalSize: number;
  tabWidth: number;
  /** When an agent needs them and Crivo is not in front. */
  flash: boolean;
  sound: boolean;
};

export const sizes = [12, 13, 14, 15, 16, 17, 18];
export const tabWidths = [2, 4, 8];

const usual: Settings = { codeSize: 14, terminalSize: 14, tabWidth: 4, flash: true, sound: false };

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
    sound: yes(kept.sound, usual.sound),
  };
}

export const saveSettings = (storage: Kept, settings: Settings) =>
  storage.setItem("settings", JSON.stringify(settings));

/** A short tone, made here: no sound file. */
export function beep() {
  const audio = new AudioContext();
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  volume.gain.value = 0.1;
  tone.frequency.value = 880;
  tone.connect(volume).connect(audio.destination);
  tone.onended = () => audio.close();
  tone.start();
  tone.stop(audio.currentTime + 0.15);
}
