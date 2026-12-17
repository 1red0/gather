import { getDb } from "@/lib/db";
import { parsePagination, respond } from "@/lib/http";
import { listAvailableTables } from "@/lib/services/tables";

/** Tables with at least one free seat. */
export function GET(request: Request) {
  return respond(async () => {
    const { offset, limit } = parsePagination(request);
    return listAvailableTables(await getDb(), offset, limit);
  });
}
