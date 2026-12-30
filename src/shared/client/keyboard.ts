/** Keys that do something from anywhere on a page. */

/** Whether a key pressed there belongs to what is being written or chosen. */
export const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/** A dialog over the page has the keys for itself. */
export const hasDialog = () => document.querySelector("dialog[open]") !== null;

/** Ctrl+Z, or Cmd+Z on a Mac, outside a field, where it is about the typing. */
export const isUndoKey = (event: KeyboardEvent): boolean =>
  event.key.toLowerCase() === "z" &&
  (event.ctrlKey || event.metaKey) &&
  !event.shiftKey &&
  !event.altKey &&
  !isTyping(event.target) &&
  !hasDialog();
