import { listHistory } from "@/lib/audit";
import { getDb } from "@/lib/db";
import { parsePagination, respond } from "@/lib/http";

/** Recent changes, newest first. */
export function GET(request: Request) {
  return respond(async () => {
    const { offset, limit } = parsePagination(request);
    return listHistory(await getDb(), offset, limit);
  });
}
