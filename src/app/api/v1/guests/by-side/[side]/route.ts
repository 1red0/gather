import { getDb } from "@/lib/db";
import { GUEST_SIDES } from "@/lib/domain/enums";
import { parseEnum, parsePagination, respond, type RouteParams } from "@/lib/http";
import { listGuests } from "@/lib/services/guests";

export function GET(request: Request, { params }: RouteParams<"side">) {
  return respond(async () => {
    const guestSide = parseEnum((await params).side, GUEST_SIDES, "guest_side");
    return listGuests(await getDb(), { ...parsePagination(request), guestSide });
  });
}
