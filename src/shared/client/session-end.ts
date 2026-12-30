/** What a page does when the server no longer knows who is signed in. */
import { leaveFor } from "./leave";

/** Lets the person sign in again; false when they didn't. */
type SignInAgain = () => Promise<boolean>;

let signInAgain: SignInAgain | null = null;

/** Has `ask` sign the person in again on the page they are on, until the returned function is called. */
export function askToSignInWith(ask: SignInAgain): () => void {
  signInAgain = ask;
  return () => {
    if (signInAgain === ask) signInAgain = null;
  };
}

/**
 * True once they are signed in again and what they were doing can go on. A
 * page that has nothing to lose yet is sent to the login page instead, which
 * comes back to it.
 */
export async function afterSessionEnd(): Promise<boolean> {
  if (signInAgain) return signInAgain();
  const here = `${window.location.pathname}${window.location.search}`;
  void leaveFor(`/login?next=${encodeURIComponent(here)}`);
  return false;
}
