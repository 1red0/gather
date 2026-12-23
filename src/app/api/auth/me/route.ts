import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { respond } from "@/lib/http";
import { receiptAccess } from "@/lib/services/attachments";

/** The signed-in user and what they may do with receipts, or 401. */
export function GET() {
  return respond(
    async () => {
      const user = await requireUser();
      // Every page waits for this answer: a preview whose database doesn't have
      // receipts yet goes on without them.
      const receipts = await receiptAccess(await getDb(), user.id).catch((error: unknown) => {
        console.error("Could not read the receipts permission:", error);
        return "none" as const;
      });
      return { ...user, receipts };
    },
    { public: true },
  );
}
