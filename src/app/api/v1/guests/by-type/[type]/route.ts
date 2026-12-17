import { getDb } from "@/lib/db";
import { GUEST_TYPES } from "@/lib/domain/enums";
import { parseEnum, parsePagination, respond, type RouteParams } from "@/lib/http";
import { listGuests } from "@/lib/services/guests";

export function GET(request: Request, { params }: RouteParams<"type">) {
  return respond(async () => {
    const guestType = parseEnum((await params).type, GUEST_TYPES, "guest_type");
    return listGuests(await getDb(), { ...parsePagination(request), guestType });
  });
}
