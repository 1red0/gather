import { countEvents } from "@/server/auth/memberships";
import { askedWedding, requireUser } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { respond } from "@/server/http";

/**
 * Get the signed-in person and what they may do in the open wedding
 *
 * @operationId getMe
 * @tag Sign-in
 * @header openWeddingHeader
 * @response 200:me:Done.
 * @responseSet account
 */
export function GET() {
  return respond(
    async () => {
      const { id, username, event, master, email, must_change_password } = await requireUser(await askedWedding());
      return {
        id,
        username,
        email,
        role: event?.role ?? "viewer",
        receipts: event?.receipts ?? "none",
        budget: event?.budget ?? "none",
        wedding: event && { id: event.id, name: event.name },
        weddings: await countEvents(await getDb(), id, master),
        ...(master && { master }),
        ...(must_change_password && { must_change_password }),
      };
    },
    { public: true },
  );
}
