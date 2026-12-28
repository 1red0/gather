import { getDb } from "@/lib/db";
import { MENU_TYPES } from "@/lib/domain/enums";
import { parseEnum, parsePagination, respond, type RouteParams } from "@/lib/http";
import { listGuests } from "@/lib/services/guests";

/**
 * List guests with one menu
 *
 * @operationId listGuestsByMenu
 * @tag Guests
 * @path guestMenuParams
 * @query paginationSchema
 * @header openWeddingHeader
 * @response 200:guest[]:Done.
 * @responseSet wedding,invalid
 */
export function GET(request: Request, { params }: RouteParams<"menuType">) {
  return respond(async () => {
    const menuType = parseEnum((await params).menuType, MENU_TYPES, "menu_type");
    return listGuests(await getDb(), { ...parsePagination(request), menuType });
  });
}
