import { currentActor, listHistory } from "@/lib/audit";
import { getDb } from "@/lib/db";
import { parsePagination, respond } from "@/lib/http";
import { receiptAccess } from "@/lib/services/attachments";

/** Recent changes, newest first. */
export function GET(request: Request) {
  return respond(async () => {
    const { offset, limit } = parsePagination(request);
    const db = await getDb();
    const receipts = await receiptAccess(db, currentActor().userId);
    return listHistory(db, offset, limit, receipts !== "none");
  });
}
