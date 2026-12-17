import { getDb } from "@/lib/db";
import { respond, type RouteParams } from "@/lib/http";
import { searchGuestsByName } from "@/lib/services/guests";

/** Case-insensitive search for guests whose name contains the given text. */
export function GET(_request: Request, { params }: RouteParams<"name">) {
  return respond(async () => searchGuestsByName(await getDb(), (await params).name));
}
