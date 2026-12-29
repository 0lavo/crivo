/**
 * Opens a folder in the place of what is open. Nothing is given up before the folder was read: a
 * wrong one, or a file dropped by mistake, leaves everything as it was. Returns why it failed.
 */
export async function openInstead<T>(
  read: () => Promise<T>,
  /** `false` keeps what is open. */
  giveUp: (opened: T) => unknown,
  show: (opened: T) => void,
): Promise<string> {
  try {
    const opened = await read();
    if ((await giveUp(opened)) !== false) show(opened);
    return "";
  } catch (reason) {
    return String(reason);
  }
}

/** How `git.rs` begins its question about a repository whose own settings run programs. */
const OWN_PROGRAMS = "This repository's own Git settings run a program when it is read:";

/** `read`; when that is its answer, asks, and reads again if the person said yes. */
export async function askingToTrust<T>(
  read: () => Promise<T>,
  ask: (question: string) => Promise<boolean>,
  trust: (asked: string) => Promise<unknown>,
): Promise<T> {
  try {
    return await read();
  } catch (reason) {
    const asked = String(reason);
    if (!asked.startsWith(OWN_PROGRAMS) || !(await ask(asked))) throw reason;
    await trust(asked);
    return read();
  }
}
