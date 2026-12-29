import { getDb } from "@/server/db";
import { GUEST_SIDES } from "@/shared/domain/enums";
import { parseEnum, parsePagination, respond, type RouteParams } from "@/server/http";
import { listGuests } from "@/features/guests/server/guest-queries";

/**
 * List guests of one side
 *
 * @operationId listGuestsBySide
 * @tag Guests
 * @path guestSideParams
 * @query paginationSchema
 * @header openWeddingHeader
 * @response 200:guest[]:Done.
 * @responseSet wedding,invalid
 */
export function GET(request: Request, { params }: RouteParams<"side">) {
  return respond(async () => {
    const guestSide = parseEnum((await params).side, GUEST_SIDES, "guest_side");
    return listGuests(await getDb(), { ...parsePagination(request), guestSide });
  });
}
