import { z } from "zod";

import { authenticate } from "@/lib/auth/users";
import { createSession, setSessionCookie } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { readJson, respond } from "@/lib/http";

const loginSchema = z.strictObject({
  username: z.string().max(256),
  password: z.string().max(1024),
});

/** Signs in with a username and password and sets the session cookie. */
export function POST(request: Request) {
  return respond(
    async () => {
      const { username, password } = await readJson(request, loginSchema);
      const db = await getDb();
      const user = await authenticate(db, username, password);
      const { token, expiresAt } = await createSession(db, user.id);
      await setSessionCookie(token, expiresAt);
      return user;
    },
    { public: true },
  );
}
