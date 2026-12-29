import { getDb } from "@/server/db";
import { MENU_TYPES } from "@/shared/domain/enums";
import { parseEnum, parsePagination, respond, type RouteParams } from "@/server/http";
import { listGuests } from "@/features/guests/server/guest-queries";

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
