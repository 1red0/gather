import { clearConfirmed, hasConfirmed } from "@/lib/auth/google";
import { passwordChangeSchema } from "@/lib/auth/schemas";
import { requireUser, setSessionCookie } from "@/lib/auth/session";
import { changeOwnPassword } from "@/lib/auth/users";
import { getDb } from "@/lib/db";
import { readJson, respond } from "@/lib/http";

/**
 * Changes the signed-in user's own password and signs their other devices
 * out. `public` only skips respond()'s own session check, which would also
 * refuse every write of a view-only account: these may change their password
 * too. requireUser() still answers 401 without a session.
 */
export function PUT(request: Request) {
  return respond(
    async () => {
      const user = await requireUser();
      const { current_password, new_password } = await readJson(request, passwordChangeSchema);
      const { token, expiresAt } = await changeOwnPassword(await getDb(), user.id, current_password, new_password, user.event?.id ?? null, await hasConfirmed(user.id));
      await clearConfirmed();
      await setSessionCookie(token, expiresAt);
      return { ok: true };
    },
    { public: true },
  );
}
