/*
 * Which wedding this tab shows. The browser's tabs share one session, which
 * only knows the wedding opened last, so each tab names its own in every
 * request (WEDDING_HEADER). To still know it after a reload, or when Back
 * loads the page again, the tab notes it in its own history entry, like
 * back-button.ts: nothing is kept once the tab is closed.
 */

/** Missing where only a part of the browser is there, as in the tests of what runs in it. */
const entry = () => (window as { history?: History }).history?.state as { wedding?: number } | null | undefined;

const noted = (): number | null => entry()?.wedding ?? null;

let shown: number | null = null;
let isLeaving = false;

/** The wedding of the page; null until it is known, and for someone in none. */
export function pageWedding(): number | null {
  if (!isLeaving && typeof window !== "undefined") shown ??= noted();
  return shown;
}

/** Says which wedding the page shows, from now until it loads again. */
export function showsWedding(id: number): void {
  if (shown === null) keepNoting();
  shown ??= id;
  if (noted() !== shown) window.history.replaceState({ ...window.history.state }, "");
}

/** The router writes entries of its own at any time, a while after a page opened say: the note goes along in all of them. */
function keepNoting(): void {
  const { history } = window;
  for (const write of ["pushState", "replaceState"] as const) {
    const original = history[write].bind(history);
    history[write] = (state: object | null, title, url) =>
      original(shown === null ? state : { ...state, wedding: shown }, title, url);
  }
}

/** Before the page is left for another wedding or account: the one that opens is the session's. */
export function forgetWedding(): void {
  isLeaving = true;
  shown = null;
  if (noted() !== null) window.history.replaceState({ ...window.history.state, wedding: undefined }, "");
}

/** The server refused what the person may no longer do: anything in this wedding, or only this. */
type Refused = "wedding" | "change";

const listeners = new Set<(refused: Refused) => void>();

export function onRefused(listener: (refused: Refused) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const sayRefused = (refused: Refused): void => listeners.forEach((listener) => listener(refused));
