import { currentActor, listHistory } from "@/lib/audit";
import { getDb } from "@/lib/db";
import { parsePagination, respond } from "@/lib/http";

/** Recent changes, newest first. */
export function GET(request: Request) {
  return respond(async () => {
    const { offset, limit } = parsePagination(request);
    const db = await getDb();
    return listHistory(db, offset, limit, (currentActor().receipts ?? "none") !== "none");
  });
}
