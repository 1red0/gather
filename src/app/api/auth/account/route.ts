import { currentActor } from "@/lib/audit";
import { clearConfirmed, clearNewGoogleAccount, hasConfirmed } from "@/lib/auth/google";
import { accountDeletionSchema } from "@/lib/auth/schemas";
import { clearSessionCookie } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { readJson, respond } from "@/lib/http";
import { deleteOwnAccount, getOwnAccount } from "@/lib/services/own-account";

/** What deleting the signed-in person's account would take along. */
export function GET() {
  return respond(async () => getOwnAccount(await getDb(), await hasConfirmed(currentActor().userId!)), { anyWedding: true });
}

/** Deletes the signed-in person's own account, view-only members' included, and signs them out. */
export function DELETE(request: Request) {
  return respond(
    async () => {
      const { current_password, delete_weddings } = await readJson(request, accountDeletionSchema);
      await deleteOwnAccount(await getDb(), { password: current_password, confirmed: await hasConfirmed(currentActor().userId!), deleteWeddings: delete_weddings });
      await clearSessionCookie();
      await clearConfirmed();
      await clearNewGoogleAccount();
      return { ok: true };
    },
    { anyWedding: true },
  );
}
