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
