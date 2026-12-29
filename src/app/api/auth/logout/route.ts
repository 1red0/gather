import { clearConfirmed, clearNewGoogleAccount } from "@/server/auth/google";
import { clearSessionCookie, deleteSession, readSessionToken } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { respond } from "@/server/http";

/**
 * Sign out
 *
 * Works also when the session has already ended.
 *
 * @operationId signOut
 * @tag Sign-in
 * @auth none
 * @response 200:ok:Done.
 */
export function POST() {
  return respond(
    async () => {
      const token = await readSessionToken();
      if (token) await deleteSession(await getDb(), token);
      await clearSessionCookie();
      // Nor anything about their Google account, for the next person at this browser.
      await clearNewGoogleAccount();
      await clearConfirmed();
      return { ok: true };
    },
    { public: true },
  );
}
