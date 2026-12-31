import { forgetWedding } from "./page-wedding";

/**
 * Loads another page from scratch, so nothing of the session or wedding that
 * was open stays on the screen. It never settles: whoever awaits it stays
 * busy until the browser has left.
 */
export function leaveFor(path: string): Promise<never> {
  forgetWedding();
  window.location.assign(path);
  return new Promise(() => undefined);
}
