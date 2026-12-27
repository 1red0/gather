import { endTrip, isAnswerTo, readGoogleAccount, rememberNewGoogleAccount, type GoogleAccount } from "@/lib/auth/google";
import { authenticateWithGoogle, linkGoogle } from "@/lib/auth/identities";
import { createSession, getSessionUser, requireUser, setSessionCookie } from "@/lib/auth/session";
import { LOGIN_RULE, assertNotThrottled, clientAddress, noteFailure } from "@/lib/auth/throttle";
import { countEvents } from "@/lib/auth/users";
import { getDb, type DB } from "@/lib/db";
import { HttpError, redirectTo, respondWith } from "@/lib/http";

/**
 * Where Google sends the browser back. It is a page load, not a call from our
 * pages, so every outcome is a redirect; what went wrong goes along as
 * `?google=`, which the sign-in and Settings pages put in words.
 */
export function GET(request: Request) {
  return respondWith(async () => redirectTo(await destination(request)), { public: true });
}

async function destination(request: Request): Promise<string> {
  const answer = new URL(request.url).searchParams;
  const trip = await endTrip();
  const back = trip?.linkTo == null ? "/login" : "/settings";
  if (!trip || !isAnswerTo(trip, answer.get("state"))) return `${back}?google=failed`;
  if (answer.get("error") === "access_denied") return `${back}?google=cancelled`;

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
    if (!google) return `${back}?google=unverified`;
    return trip.linkTo === null ? await signIn(db, google, trip.next) : await link(db, google, trip.linkTo);
  } catch (error) {
    if (error instanceof HttpError && error.status === 429) return `${back}?google=busy`;
    console.error("Sign in with Google failed:", error);
    return `${back}?google=failed`;
  }
}

async function signIn(db: DB, google: GoogleAccount, next: string): Promise<string> {
  const user = await authenticateWithGoogle(db, google);
  if (!user) {
    await rememberNewGoogleAccount(google);
    return "/sign-up/google";
  }
  const { token, expiresAt } = await createSession(db, user.id);
  await setSessionCookie(token, expiresAt);
  if (user.must_change_password) return "/new-password";
  // As after signing in with a password (LoginForm.tsx): with several weddings, or none, they choose first.
  const member = await getSessionUser(db, token);
  return (await countEvents(db, user.id, member?.master)) === 1 ? next : "/weddings";
}

async function link(db: DB, google: GoogleAccount, userId: number): Promise<string> {
  // Whoever started linking must still be the one signed in here.
  if ((await requireUser()).id !== userId) return "/settings?google=failed";
  try {
    await linkGoogle(db, userId, google);
  } catch (error) {
    if (error instanceof HttpError && error.status === 409) return "/settings?google=taken";
    throw error;
  }
  return "/settings?google=linked";
}
