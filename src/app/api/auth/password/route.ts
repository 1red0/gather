import { clearConfirmed, hasConfirmed } from "@/server/auth/google";
import { passwordChangeSchema } from "@/server/auth/schemas";
import { requireUser, setSessionCookie } from "@/server/auth/session";
import { changeOwnPassword } from "@/server/auth/change-password";
import { getDb } from "@/server/db";
import { readJson, respond } from "@/server/http";

/**
 * Change your own password
 *
 * Signs your other devices out. `current_password` isn't needed to replace a temporary password; an account without a
 * password confirms with Google first.
 *
 * @operationId changeOwnPassword
 * @tag Own account
 * @body passwordChangeSchema required
 * @response 200:ok:Done.
 * @responseSet account,invalid
 * @add 409:errorAnswer:The account has no password: confirm with Google first.
 * @add 429:errorAnswer:Too many wrong passwords.
 */
export function PUT(request: Request) {
  // `public` only skips respond()'s own session check, which would also refuse every write of a view-only account:
  // these may change their password too. requireUser() still answers 401 without a session.
  return respond(
    async () => {
      const user = await requireUser();
      const { current_password, new_password } = await readJson(request, passwordChangeSchema);
      const { token, expiresAt } = await changeOwnPassword(
        await getDb(),
        user.id,
        { current: current_password, next: new_password, confirmed: await hasConfirmed(user.id) },
        user.event?.id ?? null,
      );
      await clearConfirmed();
      await setSessionCookie(token, expiresAt);
      return { ok: true };
    },
    { public: true },
  );
}
