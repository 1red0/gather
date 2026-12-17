import { getDb } from "@/lib/db";
import { respondWith } from "@/lib/http";
import { csvResponse, seatingCsv } from "@/lib/services/exports";

export function GET() {
  return respondWith(async () => csvResponse("seating-plan.csv", await seatingCsv(await getDb())));
}
