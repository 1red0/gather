import { clearConfirmed, clearNewGoogleAccount } from "@/lib/auth/google";
import { clearSessionCookie, deleteSession, readSessionToken } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { respond } from "@/lib/http";

/** Ends the current session (also when it has already expired). */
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
