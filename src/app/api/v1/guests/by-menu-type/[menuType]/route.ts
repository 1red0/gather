import { getDb } from "@/lib/db";
import { MENU_TYPES } from "@/lib/domain/enums";
import { parseEnum, parsePagination, respond, type RouteParams } from "@/lib/http";
import { listGuests } from "@/lib/services/guests";

export function GET(request: Request, { params }: RouteParams<"menuType">) {
  return respond(async () => {
    const menuType = parseEnum((await params).menuType, MENU_TYPES, "menu_type");
    return listGuests(await getDb(), { ...parsePagination(request), menuType });
  });
}
