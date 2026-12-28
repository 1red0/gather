import { z } from "zod";

import { clearNewGoogleAccount, newGoogleAccount } from "@/lib/auth/google";
import { linkGoogle } from "@/lib/auth/identities";
import { LOGIN_RULE, assertNotThrottled, clientAddress, noteFailure } from "@/lib/auth/throttle";
import { authenticate, countEvents } from "@/lib/auth/users";
import { actorFor, createSession, getSessionUser, setSessionCookie } from "@/lib/auth/session";
import { runAs } from "@/lib/audit";
import { getDb } from "@/lib/db";
import { DEFAULT_LOOK } from "@/lib/domain/enums";
import { HttpError, readJson, respond } from "@/lib/http";
import { getAppearance } from "@/lib/services/event";

const loginSchema = z.strictObject({
  username: z.string().max(256),
  password: z.string().max(1024),
  /** Also links the Google account that has just signed in and isn't linked to anyone. */
  link_google: z.literal(true).optional(),
});

/** Signs in with a username and password and sets the session cookie. */
export function POST(request: Request) {
  return respond(
    async () => {
      const { username, password, link_google } = await readJson(request, loginSchema);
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
      if (link_google) {
        // Whoever made the temporary password knows it too: only a password of their own shows who they are.
        if (user.must_change_password) throw new HttpError(409, "This password is a temporary one. Sign in with it, choose your own, then link Google in Settings.");
        await linkGoogle(db, user.id, await newGoogleAccount());
      }
      // Not left behind for the next person at this browser.
      await clearNewGoogleAccount();
      const { token, expiresAt } = await createSession(db, user.id);
      const member = (await getSessionUser(db, token))!;
      await setSessionCookie(token, expiresAt);
      // The wedding's colours, look, lettering and material come along, so the first page after signing in already has them.
      const appearance = member.event ? await runAs(actorFor(member), () => getAppearance(db)) : { palette: "green", look: DEFAULT_LOOK, lettering: "simple", material: "smooth" };
      return { ...user, role: member.event?.role ?? "viewer", ...appearance, weddings: await countEvents(db, user.id, member.master) };
    },
    { public: true },
  );
}
