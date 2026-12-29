import { clearNewGoogleAccount, newGoogleAccount } from "@/server/auth/google";
import { linkGoogle } from "@/server/auth/identities";
import { loginSchema } from "@/server/auth/schemas";
import { LOGIN_RULE, assertNotThrottled, clientAddress, noteFailure } from "@/server/auth/throttle";
import { authenticate } from "@/server/auth/check-password";
import { countEvents } from "@/server/auth/memberships";
import { actorFor, createSession, getSessionUser, setSessionCookie } from "@/server/auth/session";
import { runAs } from "@/server/actor";
import { getDb } from "@/server/db";
import { DEFAULT_LOOK } from "@/shared/domain/enums";
import { HttpError, readJson, respond } from "@/server/http";
import { getAppearance } from "@/features/event/server/appearance";

/**
 * Sign in with a username and password
 *
 * Sets the session cookie. With `link_google: true` it also links the Google account that has just signed in and
 * isn't linked to anyone.
 *
 * @operationId signIn
 * @tag Sign-in
 * @auth none
 * @body loginSchema required
 * @response 200:signedIn:Done.
 * @responseSet invalid
 * @add 401:errorAnswer:The username or the password is wrong.
 * @add 403:errorAnswer:The account is blocked or its temporary password has expired.
 * @add 404:errorAnswer:This server has no Google sign-in.
 * @add 409:errorAnswer:Google can't be linked: the password is a temporary one or one of the accounts is linked already.
 * @add 410:errorAnswer:Google sign-in was too long ago to link the account.
 * @add 429:errorAnswer:Too many failed attempts for this account or from this network address.
 */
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
        if (user.must_change_password)
          throw new HttpError(
            409,
            "This password is a temporary one. Sign in with it, choose your own, then link Google in Settings.",
          );
        await linkGoogle(db, user.id, await newGoogleAccount());
      }
      // Not left behind for the next person at this browser.
      await clearNewGoogleAccount();
      const { token, expiresAt } = await createSession(db, user.id);
      const member = (await getSessionUser(db, token))!;
      await setSessionCookie(token, expiresAt);
      // The wedding's colours, look, lettering and material come along, so the first page after signing in already has them.
      const appearance = member.event
        ? await runAs(actorFor(member), () => getAppearance(db))
        : { palette: "green", look: DEFAULT_LOOK, lettering: "simple", material: "smooth" };
      return {
        ...user,
        role: member.event?.role ?? "viewer",
        ...appearance,
        weddings: await countEvents(db, user.id, member.master),
      };
    },
    { public: true },
  );
}
