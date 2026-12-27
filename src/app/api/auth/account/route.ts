import { z } from "zod";

import { currentActor } from "@/lib/audit";
import { clearConfirmed, clearNewGoogleAccount, hasConfirmed } from "@/lib/auth/google";
import { clearSessionCookie } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { readJson, respond } from "@/lib/http";
import { deleteOwnAccount, getOwnAccount } from "@/lib/services/own-account";

const deletionSchema = z.strictObject({
  /** Someone who has none (they sign in with Google) confirms with Google instead. */
  current_password: z.string().max(1024).optional(),
  /** The weddings to delete too: at least all those that can't stay without them. */
  delete_weddings: z.array(z.int().positive()).max(10_000),
});

/** What deleting the signed-in person's account would take along. */
export function GET() {
  return respond(async () => getOwnAccount(await getDb(), await hasConfirmed(currentActor().userId!)), { anyWedding: true });
}

/** Deletes the signed-in person's own account, view-only members' included, and signs them out. */
export function DELETE(request: Request) {
  return respond(
    async () => {
      const { current_password, delete_weddings } = await readJson(request, deletionSchema);
      await deleteOwnAccount(await getDb(), { password: current_password, confirmed: await hasConfirmed(currentActor().userId!), deleteWeddings: delete_weddings });
      await clearSessionCookie();
      await clearConfirmed();
      await clearNewGoogleAccount();
      return { ok: true };
    },
    { anyWedding: true },
  );
}
