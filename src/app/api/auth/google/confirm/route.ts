import { currentActor } from "@/lib/audit";
import { startTrip } from "@/lib/auth/google";
import { respond } from "@/lib/http";

/** For someone who has no password: answers with Google's address, where they show it's them before choosing one. */
export function POST(request: Request) {
  return respond(async () => ({ url: await startTrip(request, { next: "/settings", purpose: "confirm", userId: currentActor().userId! }) }), { anyWedding: true });
}
