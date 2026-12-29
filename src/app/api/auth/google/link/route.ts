import { currentActor } from "@/server/actor";
import { googleEnabled, hasConfirmed, startTrip } from "@/server/auth/google";
import { signInMethods, unlinkGoogle } from "@/server/auth/identities";
import { passwordConfirmationSchema } from "@/server/auth/schemas";
import { confirmPassword } from "@/server/auth/check-password";
import { getDb } from "@/server/db";
import { readJson, respond } from "@/server/http";

/**
 * Get how the signed-in person can sign in
 *
 * @operationId getSignInMethods
 * @tag Google
 * @response 200:googleLink:Done.
 * @responseSet account
 */
export function GET() {
  return respond(
    async () => {
      const userId = currentActor().userId!;
      return {
        available: googleEnabled(),
        confirmed: await hasConfirmed(userId),
        ...(await signInMethods(await getDb(), userId)),
      };
    },
    { anyWedding: true },
  );
}

/**
 * Start linking a Google account
 *
 * @operationId startGoogleLink
 * @tag Google
 * @body passwordConfirmationSchema required
 * @response 200:googleAddress:Done.
 * @responseSet account,invalid
 * @add 404:errorAnswer:This server has no Google sign-in.
 * @add 429:errorAnswer:Too many wrong passwords.
 */
export function POST(request: Request) {
  // It asks for the password first, as changing it does: whoever finds a browser signed in must not be able to add a way
  // in of their own.
  return respond(
    async () => {
      const { current_password } = await readJson(request, passwordConfirmationSchema);
      const userId = currentActor().userId!;
      await confirmPassword(await getDb(), userId, current_password);
      return { url: await startTrip(request, { next: "/settings", purpose: "link", userId }) };
    },
    { anyWedding: true },
  );
}

/**
 * Unlink the Google account
 *
 * @operationId unlinkGoogle
 * @tag Google
 * @response 200:ok:Done.
 * @responseSet account
 * @add 409:errorAnswer:The account has no password to sign in with.
 */
export function DELETE() {
  return respond(
    async () => {
      await unlinkGoogle(await getDb(), currentActor().userId!);
      return { ok: true };
    },
    { anyWedding: true },
  );
}
