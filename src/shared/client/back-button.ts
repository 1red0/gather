/*
 * The phone's Back button and swipe close the popup on top instead of leaving
 * the page behind it. Each open popup has an entry of its own in the browser's
 * history, with the page's address: `popups` in it says how many are open there.
 */

/** Closes a popup, or asks first and leaves it open. */
type Dismiss = () => void;

const open: Dismiss[] = [];

/** The page the popups are on. */
let page = "";

/** Our own step back is on its way: the entries are counted again once it is done. */
let stepping = false;

const entries = (): number => (window.history.state as { popups?: number } | null)?.popups ?? 0;

/** Adds the entries that are missing, or steps back over those of popups that are closed. */
function settle(): void {
  if (stepping) return;
  const before = entries();
  if (before > open.length) {
    stepping = true;
    window.history.go(open.length - before);
  }
  for (let popups = before + 1; popups <= open.length; popups++)
    window.history.pushState({ ...window.history.state, popups }, "");
}

/** Whether a popup is open or just closing: until then the page's address and its entry are not to be changed. */
export const hasPopup = (): boolean => open.length > 0 || stepping || entries() > 0;

/** Closes what lies above the entry the browser went back to; a popup that stays open to ask gets its entry back. */
function onPopState(event: PopStateEvent): void {
  const wasOurs = stepping;
  stepping = false;
  if ((!wasOurs && open.length === 0) || window.location.href !== page) return;
  // It is still the same page: its router must not show it afresh, nor give up a link that was just followed.
  event.stopImmediatePropagation();
  if (!wasOurs) for (const dismiss of open.slice(entries()).reverse()) dismiss();
  setTimeout(settle);
}

/** Has Back dismiss a popup that just opened, until the function it returns says that it is closed. */
export function closeOnBack(dismiss: Dismiss): () => void {
  page = window.location.href;
  // `capture` puts it before the router's own listener.
  window.addEventListener("popstate", onPopState, { capture: true });
  open.push(dismiss);
  settle();
  return () => {
    const place = open.indexOf(dismiss);
    if (place === -1) return;
    open.splice(place, 1);
    // Later, as another popup may open in its place right away.
    setTimeout(settle);
  };
}
