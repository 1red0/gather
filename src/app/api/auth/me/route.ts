import { eraseCancelled } from "@/features/weddings/server/cancelling";
import { countEvents, whoToAsk } from "@/server/auth/memberships";
import { askedWedding, requireUser } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { respond } from "@/server/http";

type OpenWedding = NonNullable<Awaited<ReturnType<typeof requireUser>>["event"]>;

/** What they may do in the open wedding, and for a viewer who could let them do more. */
const inWedding = async ({ id, name, cancelled_at, role, receipts, budget }: OpenWedding) => ({
  role,
  receipts,
  budget,
  wedding: { id, name, cancelled_at },
  ...(role === "viewer" && { ask: await whoToAsk(await getDb(), id) }),
});

const NOWHERE = { role: "viewer", receipts: "none", budget: "none", wedding: null } as const;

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
      // Before anything is shown of them.
      const db = await getDb();
      await eraseCancelled(db);
      const { id, username, event, master, email, must_change_password } = await requireUser(await askedWedding());
      return {
        id,
        username,
        email,
        ...(event ? await inWedding(event) : NOWHERE),
        weddings: await countEvents(db, id, master),
        ...(master && { master }),
        ...(must_change_password && { must_change_password }),
      };
    },
    { public: true },
  );
}
