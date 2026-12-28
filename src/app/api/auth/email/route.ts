import { currentActor } from "@/lib/audit";
import { setEmail } from "@/lib/auth/identities";
import { emailChangeSchema } from "@/lib/auth/schemas";
import { SIGN_UP_RULE, assertNotThrottled, clientAddress, noteFailure } from "@/lib/auth/throttle";
import { emailSchema } from "@/lib/auth/users";
import { getDb } from "@/lib/db";
import { HttpError, readJson, respond } from "@/lib/http";

/**
 * Change your own email
 *
 * @operationId changeOwnEmail
 * @tag Own account
 * @body emailChangeSchema required
 * @response 200:email:Done.
 * @responseSet account,invalid
 * @add 409:errorAnswer:Another account has this email or it is that of the linked Google account.
 * @add 429:errorAnswer:Too many attempts from this network address. Try again in a few minutes.
 */
export function PUT(request: Request) {
  // Nothing is sent to it, so it only keeps a second account from being made with it.
  return respond(
    async () => {
      const body = await readJson(request, emailChangeSchema);
      const email = emailSchema.parse(body.email);
      const db = await getDb();
      const address = clientAddress(request);
      await assertNotThrottled(db, SIGN_UP_RULE, address);
      try {
        await setEmail(db, currentActor().userId!, email);
      } catch (error) {
        // It tells which emails have an account, as signing up does: not for trying many.
        if (error instanceof HttpError && error.status === 409) await noteFailure(db, SIGN_UP_RULE, address);
        throw error;
      }
      return { email };
    },
    { anyWedding: true },
  );
}
