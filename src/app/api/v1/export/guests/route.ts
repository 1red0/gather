import { getDb } from "@/lib/db";
import { respondWith } from "@/lib/http";
import { csvResponse, guestListCsv } from "@/lib/services/exports";

export function GET() {
  return respondWith(async () => csvResponse("guest-list.csv", await guestListCsv(await getDb())));
}
