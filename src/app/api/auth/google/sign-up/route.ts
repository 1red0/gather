import { z } from "zod";

import { clearNewGoogleAccount, newGoogleAccount } from "@/lib/auth/google";
import { signUpWithGoogle, suggestUsername } from "@/lib/auth/identities";
import { createSession, setSessionCookie } from "@/lib/auth/session";
import { SIGN_UP_RULE, assertNotThrottled, clientAddress, noteFailure } from "@/lib/auth/throttle";
import { emailTaken, usernameSchema } from "@/lib/auth/users";
import { getDb } from "@/lib/db";
import { readJson, respond } from "@/lib/http";

/** The Google account that has just signed in and has no Gather account, with a username to start from. `has_account` when one of ours has its email: then they sign in to that one, and can't make another. */
export function GET() {
  return respond(
    async () => {
      const { email } = await newGoogleAccount();
      const db = await getDb();
      return { email, username: await suggestUsername(db, email), has_account: await emailTaken(db, email) };
    },
    { public: true },
  );
}

/** Makes an account for that Google account, in no wedding yet, and signs them in. */
export function POST(request: Request) {
  return respond(
    async () => {
      const body = await readJson(request, z.strictObject({ username: z.string().max(256) }));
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
      return user;
    },
    { public: true },
  );
}
