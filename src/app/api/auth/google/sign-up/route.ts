import { clearNewGoogleAccount, newGoogleAccount } from "@/lib/auth/google";
import { signUpWithGoogle, suggestUsername } from "@/lib/auth/identities";
import { usernameChangeSchema } from "@/lib/auth/schemas";
import { createSession, setSessionCookie } from "@/lib/auth/session";
import { SIGN_UP_RULE, assertNotThrottled, clientAddress, noteFailure } from "@/lib/auth/throttle";
import { emailTaken, usernameSchema } from "@/lib/auth/users";
import { getDb } from "@/lib/db";
import { destinationAfterSignIn } from "@/lib/domain/paths";
import { readJson, respond } from "@/lib/http";

/**
 * Get the Google account that is waiting for an account here
 *
 * @operationId getNewGoogleAccount
 * @tag Google
 * @auth none
 * @response 200:newGoogleAccount:Done.
 * @add 404:errorAnswer:This server has no Google sign-in.
 * @add 410:errorAnswer:There is none or it waited too long.
 */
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

/**
 * Make an account for that Google account and sign in to it
 *
 * @operationId signUpWithGoogle
 * @tag Google
 * @auth none
 * @body usernameChangeSchema required
 * @response 200:signedUpWithGoogle:Done.
 * @responseSet invalid
 * @add 404:errorAnswer:This server has no Google sign-in.
 * @add 409:errorAnswer:The username or the email has an account.
 * @add 410:errorAnswer:No Google account is waiting or it waited too long.
 * @add 429:errorAnswer:Too many attempts from this network address. Try again in a few minutes.
 */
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
