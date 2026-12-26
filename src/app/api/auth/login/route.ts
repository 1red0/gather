import { z } from "zod";

import { LOGIN_RULE, assertNotThrottled, clientAddress, noteFailure } from "@/lib/auth/throttle";
import { authenticate, countEvents } from "@/lib/auth/users";
import { actorFor, createSession, getSessionUser, setSessionCookie } from "@/lib/auth/session";
import { runAs } from "@/lib/audit";
import { getDb } from "@/lib/db";
import { HttpError, readJson, respond } from "@/lib/http";
import { getPalette } from "@/lib/services/event";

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
      // Per-network limit, on top of the per-account lockout in authenticate().
      const address = clientAddress(request);
      await assertNotThrottled(db, LOGIN_RULE, address);
      let user;
      try {
        user = await authenticate(db, username, password);
      } catch (error) {
        if (error instanceof HttpError && error.status === 401) await noteFailure(db, LOGIN_RULE, address);
        throw error;
      }
      const { token, expiresAt } = await createSession(db, user.id);
      const member = (await getSessionUser(db, token))!;
      await setSessionCookie(token, expiresAt);
      // The wedding's colours come along, so the first page after signing in already has them.
      const palette = member.event ? await runAs(actorFor(member), () => getPalette(db)) : "green";
      return { ...user, role: member.event?.role ?? "viewer", palette, weddings: await countEvents(db, user.id, member.master) };
    },
    { public: true },
  );
}
