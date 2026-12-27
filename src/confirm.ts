type Dialog = Pick<HTMLDialogElement, "open" | "returnValue" | "showModal" | "addEventListener">;

/**
 * Writes the question with `write`, opens `dialog` and says whether it was closed by its "yes"
 * button: anything else is a no, and so is a question asked while another is up.
 */
export async function confirm(dialog: Dialog, write?: () => Promise<unknown>): Promise<boolean> {
  if (dialog.open) return false;
  if (write) await write();
  // Some ways of closing leave it as it was, and the last yes would answer again.
  dialog.returnValue = "";
  dialog.showModal();
  return new Promise((resolve) =>
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "yes"), { once: true }),
  );
}
