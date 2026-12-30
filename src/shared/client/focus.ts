/** Keeps someone on a keyboard or a screen reader where they were when what they stood on goes away. */

const CONTROLS = "button, a[href], input, select, textarea";

/** The browser puts focus on the page itself once the control that had it is gone. */
const isLost = () => !document.activeElement || document.activeElement === document.body;

const controlsIn = (row: Element) => [...row.querySelectorAll<HTMLElement>(CONTROLS)];

const focusOn = (element: HTMLElement | null | undefined) => element?.focus({ preventScroll: true });

/** Back to a control, if focus is on nothing; to the page's content when the control is gone too. */
export function focusAgain(control: Element | null): void {
  if (!isLost()) return;
  if (control instanceof HTMLElement && control.isConnected) focusOn(control);
  if (isLost()) focusOn(document.getElementById("main-content"));
}

/** Where someone is in a list: which of its rows, and which of the row's controls. */
export interface Place {
  control: Element;
  row: number;
  /** -1 when the row itself is the control. */
  within: number;
}

export function placeIn(list: Element, control: Element): Place | null {
  const rows = [...list.children];
  const own = rows.find((row) => row.contains(control));
  return own ? { control, row: rows.indexOf(own), within: controlsIn(own).findIndex((one) => one === control) } : null;
}

/** When focus is lost: the control again if it only moved, or the same one of the row that took its place. */
export function focusPlace(list: Element, { control, row, within }: Place): void {
  if (!isLost()) return;
  const next = control.isConnected ? null : list.children[Math.min(row, list.children.length - 1)];
  if (next instanceof HTMLElement)
    focusOn(within === -1 ? next : (controlsIn(next)[within] ?? controlsIn(next).at(-1)));
  focusAgain(control);
}
