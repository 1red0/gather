/*
 * What would be lost if the page loaded again now. Forms on a page say so
 * themselves (`useUnsaved`); one in a dialog doesn't have to, as an open
 * dialog is always left alone.
 */

const unsaved = new Set<symbol>();

/** Marks something typed or picked as not saved yet, until the function it returns is called. */
export function markUnsaved(): () => void {
  const mark = Symbol("unsaved");
  unsaved.add(mark);
  return () => void unsaved.delete(mark);
}

/** Whether they are in the middle of something: a dialog is open, or something on the page isn't saved. */
export const isInTheMiddle = (): boolean => unsaved.size > 0 || document.querySelector("dialog[open]") !== null;

const TEXTS = new Set(["text", "email", "tel", "url", "number", "password"]);

const isText = (field: EventTarget | null): field is HTMLInputElement | HTMLTextAreaElement =>
  field instanceof HTMLTextAreaElement || (field instanceof HTMLInputElement && TEXTS.has(field.type));

/** Watches for typed text; the function it returns says whether some is still on the page. A search or a tick isn't text. */
export function watchTyping(signal: AbortSignal): () => boolean {
  const typed = new Set<HTMLInputElement | HTMLTextAreaElement>();
  const onInput = ({ target }: Event) => {
    if (isText(target)) typed.add(target);
  };
  document.addEventListener("input", onInput, { capture: true, signal });
  return () => [...typed].some((field) => field.isConnected && field.value !== "");
}
