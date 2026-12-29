import { currentActor } from "@/server/audit";
import { startTrip } from "@/server/auth/google";
import { respond } from "@/server/http";

/**
 * Start confirming with Google that it's them
 *
 * For someone without a password, before they choose one or delete their account.
 *
 * @operationId startGoogleConfirmation
 * @tag Google
 * @response 200:googleAddress:Done.
 * @responseSet account
 * @add 404:errorAnswer:This server has no Google sign-in.
 */
export function POST(request: Request) {
  return respond(
    async () => ({
      url: await startTrip(request, { next: "/settings", purpose: "confirm", userId: currentActor().userId! }),
    }),
    { anyWedding: true },
  );
}
