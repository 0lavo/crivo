type Dialog = Pick<HTMLDialogElement, "returnValue" | "showModal" | "addEventListener">;

/** Opens `dialog` and says whether it was closed by its "yes" button: anything else is a no. */
export function confirm(dialog: Dialog): Promise<boolean> {
  // Some ways of closing leave it as it was, and the last yes would answer again.
  dialog.returnValue = "";
  dialog.showModal();
  return new Promise((resolve) =>
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "yes"), { once: true }),
  );
}
