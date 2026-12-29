import { clearConfirmed, hasConfirmed } from "@/lib/auth/google";
import { passwordChangeSchema } from "@/lib/auth/schemas";
import { requireUser, setSessionCookie } from "@/lib/auth/session";
import { changeOwnPassword } from "@/lib/auth/users";
import { getDb } from "@/lib/db";
import { readJson, respond } from "@/lib/http";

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
        current_password,
        new_password,
        user.event?.id ?? null,
        await hasConfirmed(user.id),
      );
      await clearConfirmed();
      await setSessionCookie(token, expiresAt);
      return { ok: true };
    },
    { public: true },
  );
}
