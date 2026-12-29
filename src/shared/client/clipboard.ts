/** How long to wait for the browser to confirm a copy started on the tap. */
export const CLIPBOARD_WAIT_MS = 600;

/** Out of date for TypeScript, but still the only copy that every iPhone browser does at once. */
interface CopyCommand {
  execCommand: (command: "copy") => boolean;
}

/** Older browsers, and pages without HTTPS, have none of it or only a part. */
const clipboard = (): Partial<Clipboard> | undefined => (navigator as { clipboard?: Partial<Clipboard> }).clipboard;

/**
 * Copies text at once, before this call returns, with the browser's older copy
 * command. It is the way that works everywhere on an iPhone: Chrome there holds
 * every Clipboard API call until the app itself approves it, and by then Safari's
 * engine may no longer count it as part of the tap and refuse it, or never answer.
 */
export function copyNow(text: string): boolean {
  const focused = document.activeElement;
  // Behind an open dialog the page can't be selected from, so the text goes inside the top one.
  const holder = [...document.querySelectorAll("dialog[open]")].at(-1) ?? document.body;
  const field = document.createElement("textarea");
  field.value = text;
  field.readOnly = true; // No keyboard on phones.
  field.setAttribute("aria-hidden", "true");
  field.className = "copy-source";
  holder.append(field);
  try {
    field.focus({ preventScroll: true });
    field.setSelectionRange(0, text.length);
    return (document as CopyCommand).execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
    if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
  }
}

/** Copies text the page already has, inside the tap that asked for it. False when the browser refuses or doesn't answer. */
export async function copyText(text: string): Promise<boolean> {
  if (copyNow(text)) return true;
  try {
    return await settleWithin(
      navigator.clipboard.writeText(text).then(() => true),
      CLIPBOARD_WAIT_MS,
    );
  } catch {
    return false; // No Clipboard API at all.
  }
}

/**
 * Starts copying a link that is still being fetched, inside the tap that asked
 * for it (iPhone Safari only allows that). Resolves true once the browser
 * confirms, false when it refuses or the API is missing.
 */
export function startClipboardWrite(link: Promise<string>): Promise<boolean> {
  if (typeof ClipboardItem === "undefined" || !clipboard()?.write) return Promise.resolve(false);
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
