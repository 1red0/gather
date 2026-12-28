import { passwordSchema, signUpSchema } from "@/lib/auth/schemas";
import { createSession, setSessionCookie } from "@/lib/auth/session";
import { SIGN_UP_RULE, assertNotThrottled, clientAddress, noteFailure } from "@/lib/auth/throttle";
import { emailSchema, signUp, usernameSchema } from "@/lib/auth/users";
import { getDb } from "@/lib/db";
import { readJson, respond } from "@/lib/http";

/**
 * Make an account and sign in to it
 *
 * The account is in no wedding yet. The username has 3-64 letters, digits, dots, dashes or underscores, and the
 * password 10-256 characters.
 *
 * @operationId signUp
 * @tag Sign-in
 * @auth none
 * @body signUpSchema required
 * @response 200:signedUp:Done.
 * @responseSet invalid
 * @add 409:errorAnswer:The username or the email has an account.
 * @add 429:errorAnswer:Too many attempts from this network address. Try again in a few minutes.
 */
export function POST(request: Request) {
  return respond(
    async () => {
      const body = await readJson(request, signUpSchema);
      // One after the other, so the form shows one thing to correct at a time.
      const username = usernameSchema.parse(body.username);
      const email = emailSchema.parse(body.email);
      const password = passwordSchema.parse(body.password);
      const db = await getDb();
      const address = clientAddress(request);
      await assertNotThrottled(db, SIGN_UP_RULE, address);
      // Counted before the work, so many at once don't slip through.
      await noteFailure(db, SIGN_UP_RULE, address);
      const user = await signUp(db, username, email, password);
      const { token, expiresAt } = await createSession(db, user.id);
      await setSessionCookie(token, expiresAt);
      return user;
    },
    { public: true },
  );
}
