import { z } from "zod";

import { createSession, setSessionCookie } from "@/lib/auth/session";
import { SIGN_UP_RULE, assertNotThrottled, clientAddress, noteFailure } from "@/lib/auth/throttle";
import { emailSchema, passwordSchema, signUp, usernameSchema } from "@/lib/auth/users";
import { getDb } from "@/lib/db";
import { readJson, respond } from "@/lib/http";

const signUpSchema = z.strictObject({ username: z.string().max(256), email: z.string().max(1024), password: z.string().max(1024) });

/** Makes an account for whoever asks, in no wedding yet, and signs them in. */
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
