import { getDb } from "@/lib/db";
import { GUEST_TYPES } from "@/lib/domain/enums";
import { parseEnum, parsePagination, respond, type RouteParams } from "@/lib/http";
import { listGuests } from "@/lib/services/guests";

/**
 * List guests of one type
 *
 * @operationId listGuestsByType
 * @tag Guests
 * @path guestTypeParams
 * @query paginationSchema
 * @header openWeddingHeader
 * @response 200:guest[]:Done.
 * @responseSet wedding,invalid
 */
export function GET(request: Request, { params }: RouteParams<"type">) {
  return respond(async () => {
    const guestType = parseEnum((await params).type, GUEST_TYPES, "guest_type");
    return listGuests(await getDb(), { ...parsePagination(request), guestType });
  });
}
