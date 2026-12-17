import { getDb } from "@/lib/db";
import { respondWith } from "@/lib/http";
import { childrenCsv, csvResponse } from "@/lib/services/exports";

export function GET() {
  return respondWith(async () => csvResponse("children.csv", await childrenCsv(await getDb())));
}
