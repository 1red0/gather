import { clearNewGoogleAccount, newGoogleAccount } from "@/lib/auth/google";
import { signUpWithGoogle, suggestUsername } from "@/lib/auth/identities";
import { usernameChangeSchema } from "@/lib/auth/schemas";
import { createSession, setSessionCookie } from "@/lib/auth/session";
import { SIGN_UP_RULE, assertNotThrottled, clientAddress, noteFailure } from "@/lib/auth/throttle";
import { emailTaken, usernameSchema } from "@/lib/auth/users";
import { getDb } from "@/lib/db";
import { destinationAfterSignIn } from "@/lib/domain/paths";
import { readJson, respond } from "@/lib/http";

/** The Google account that has just signed in and has no Gather account, with a username to start from. `has_account` when one of ours has its email: then they sign in to that one, and can't make another. `next` is where they were going. */
export function GET() {
  return respond(
    async () => {
      const { email, next } = await newGoogleAccount();
      const db = await getDb();
      return { email, username: await suggestUsername(db, email), has_account: await emailTaken(db, email), next };
    },
    { public: true },
  );
}

/** Makes an account for that Google account, in no wedding yet, and signs them in; `next` is the page to go to. */
export function POST(request: Request) {
  return respond(
    async () => {
      const body = await readJson(request, usernameChangeSchema);
      const username = usernameSchema.parse(body.username);
      const google = await newGoogleAccount();
      const db = await getDb();
      const address = clientAddress(request);
      await assertNotThrottled(db, SIGN_UP_RULE, address);
      // As for any other sign-up: every try counts.
      await noteFailure(db, SIGN_UP_RULE, address);
      const user = await signUpWithGoogle(db, username, google);
      await clearNewGoogleAccount();
      const { token, expiresAt } = await createSession(db, user.id);
      await setSessionCookie(token, expiresAt);
      return { ...user, next: destinationAfterSignIn(google.next, 0) };
    },
    { public: true },
  );
}
