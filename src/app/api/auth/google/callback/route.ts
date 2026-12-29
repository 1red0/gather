import {
  clearNewGoogleAccount,
  endTrip,
  isAnswerTo,
  readGoogleAccount,
  rememberConfirmed,
  rememberNewGoogleAccount,
  type GoogleAccount,
} from "@/server/auth/google";
import { authenticateWithGoogle, isLinkedTo, linkGoogle } from "@/server/auth/identities";
import { createSession, getSessionUser, requireUser, setSessionCookie } from "@/server/auth/session";
import { LOGIN_RULE, assertNotThrottled, clientAddress, noteFailure } from "@/server/auth/throttle";
import { countEvents } from "@/server/auth/memberships";
import { getDb, type DB } from "@/server/db";
import { destinationAfterSignIn, withNext } from "@/shared/domain/paths";
import { HttpError, redirectTo, respondWith } from "@/server/http";
import { reportError } from "@/server/monitoring";

/**
 * Where Google sends the browser back
 *
 * Every outcome is a redirect to a page of the app; what went wrong goes along as `?google=`.
 *
 * @operationId finishGoogleSignIn
 * @tag Google
 * @auth none
 * @query googleCallbackQuery
 * @response 303
 * @responseDescription On to another page.
 * @responseSet invalid
 */
export function GET(request: Request) {
  // A page load, not a call from our pages: the sign-in and Settings pages put `?google=` in words.
  return respondWith(async () => redirectTo(await destination(request)), { public: true });
}

async function destination(request: Request): Promise<string> {
  const answer = new URL(request.url).searchParams;
  const trip = await endTrip();
  /** Back where they started, which says what went wrong; signing in another way still leads where they were going. */
  const back = (result: string) =>
    trip && trip.purpose !== "sign-in" ? `/settings?google=${result}` : withNext(`/login?google=${result}`, trip?.next);
  if (!trip || !isAnswerTo(trip, answer.get("state"))) return back("failed");
  if (answer.get("error") === "access_denied") return back("cancelled");

  try {
    const db = await getDb();
    const address = clientAddress(request);
    await assertNotThrottled(db, LOGIN_RULE, address);
    let google: GoogleAccount | null;
    try {
      google = await readGoogleAccount(request, trip, answer.get("code") ?? "");
    } catch (error) {
      await noteFailure(db, LOGIN_RULE, address);
      throw error;
    }
    if (!google) return back("unverified");
    if (trip.purpose === "sign-in") return await signIn(db, google, trip.next);
    // Whoever started this in Settings must still be the one signed in here.
    const { id } = await requireUser();
    if (id !== trip.userId) return back("failed");
    return trip.purpose === "link" ? await link(db, google, id) : await confirm(db, google, id);
  } catch (error) {
    if (error instanceof HttpError && error.status === 429) return back("busy");
    reportError("Sign in with Google failed", error);
    return back("failed");
  }
}

async function signIn(db: DB, google: GoogleAccount, next: string): Promise<string> {
  let user;
  try {
    user = await authenticateWithGoogle(db, google);
  } catch (error) {
    if (error instanceof HttpError && error.status === 403) return "/login?google=blocked";
    throw error;
  }
  if (!user) {
    await rememberNewGoogleAccount({ ...google, next });
    return "/sign-up/google";
  }
  await clearNewGoogleAccount();
  const { token, expiresAt } = await createSession(db, user.id);
  await setSessionCookie(token, expiresAt);
  if (user.must_change_password) return withNext("/new-password", next);
  const member = await getSessionUser(db, token);
  return destinationAfterSignIn(next, await countEvents(db, user.id, member?.master));
}

async function link(db: DB, google: GoogleAccount, userId: number): Promise<string> {
  try {
    await linkGoogle(db, userId, google);
  } catch (error) {
    if (error instanceof HttpError && error.status === 409) return "/settings?google=taken";
    throw error;
  }
  return "/settings?google=linked";
}

/** Someone without a password shows it's them, to choose one. */
async function confirm(db: DB, google: GoogleAccount, userId: number): Promise<string> {
  if (!(await isLinkedTo(db, userId, google))) return "/settings?google=other";
  await rememberConfirmed(userId);
  return "/settings?google=confirmed";
}
