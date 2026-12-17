import { getDb } from "@/lib/db";
import { parseId, parsePagination, respond, type RouteParams } from "@/lib/http";
import { listTableGuests } from "@/lib/services/tables";

export function GET(request: Request, { params }: RouteParams<"id">) {
  return respond(async () => {
    const { offset, limit } = parsePagination(request);
    return listTableGuests(await getDb(), parseId((await params).id), offset, limit);
  });
}
