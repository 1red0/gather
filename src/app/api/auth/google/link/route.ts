import { currentActor } from "@/lib/audit";
import { googleEnabled, hasConfirmed, startTrip } from "@/lib/auth/google";
import { signInMethods, unlinkGoogle } from "@/lib/auth/identities";
import { passwordConfirmationSchema } from "@/lib/auth/schemas";
import { confirmPassword } from "@/lib/auth/users";
import { getDb } from "@/lib/db";
import { readJson, respond } from "@/lib/http";

/** How the signed-in person can sign in: `available` says whether this server knows Google at all, `confirmed` whether they have just shown Google it's them. */
export function GET() {
  return respond(
    async () => {
      const userId = currentActor().userId!;
      return { available: googleEnabled(), confirmed: await hasConfirmed(userId), ...(await signInMethods(await getDb(), userId)) };
    },
    { anyWedding: true },
  );
}

/**
 * Starts linking a Google account and answers with Google's address to go to.
 * It asks for the password first, as changing it does: whoever finds a browser
 * signed in must not be able to add a way in of their own.
 */
export function POST(request: Request) {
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

/** Unlinks it; refused for someone who has no password to sign in with. */
export function DELETE() {
  return respond(
    async () => {
      await unlinkGoogle(await getDb(), currentActor().userId!);
      return { ok: true };
    },
    { anyWedding: true },
  );
}
