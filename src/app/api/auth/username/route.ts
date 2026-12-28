import { currentActor } from "@/lib/audit";
import { usernameChangeSchema } from "@/lib/auth/schemas";
import { SIGN_UP_RULE, assertNotThrottled, clientAddress, noteFailure } from "@/lib/auth/throttle";
import { changeUsername, usernameSchema } from "@/lib/auth/users";
import { getDb } from "@/lib/db";
import { HttpError, readJson, respond } from "@/lib/http";

/**
 * Change your own username
 *
 * @operationId changeOwnUsername
 * @tag Own account
 * @body usernameChangeSchema required
 * @response 200:username:Done.
 * @responseSet account,invalid
 * @add 409:errorAnswer:The username is taken.
 * @add 429:errorAnswer:Too many attempts from this network address. Try again in a few minutes.
 */
export function PUT(request: Request) {
  return respond(
    async () => {
      const body = await readJson(request, usernameChangeSchema);
      const username = usernameSchema.parse(body.username);
      const db = await getDb();
      const address = clientAddress(request);
      await assertNotThrottled(db, SIGN_UP_RULE, address);
      try {
        await changeUsername(db, currentActor().userId!, username);
      } catch (error) {
        // It tells which usernames exist, as signing up does: not for trying many.
        if (error instanceof HttpError && error.status === 409) await noteFailure(db, SIGN_UP_RULE, address);
        throw error;
      }
      return { username };
    },
    { anyWedding: true },
  );
}
