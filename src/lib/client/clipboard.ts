/** How long to wait for the browser to confirm a copy started on the tap. */
export const CLIPBOARD_WAIT_MS = 1500;

/**
 * Starts copying a link that is still being fetched, inside the tap that asked
 * for it (iPhone Safari only allows that). Resolves true once the browser
 * confirms, false when it refuses or the API is missing.
 */
export function startClipboardWrite(link: Promise<string>): Promise<boolean> {
  if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) return Promise.resolve(false);
  try {
    return navigator.clipboard
      .write([new ClipboardItem({ "text/plain": link.then((url) => new Blob([url], { type: "text/plain" })) })])
      .then(
        () => true,
        () => false,
      );
  } catch {
    return Promise.resolve(false);
  }
}

/** The promise's answer, or false when it hasn't settled within `ms`. */
export function settleWithin(promise: Promise<boolean>, ms: number): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(false);
      },
    );
  });
}
