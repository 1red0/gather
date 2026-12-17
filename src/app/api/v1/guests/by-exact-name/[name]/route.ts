import { getDb } from "@/lib/db";
import { respond, type RouteParams } from "@/lib/http";
import { findGuestByExactName } from "@/lib/services/guests";

export function GET(_request: Request, { params }: RouteParams<"name">) {
  return respond(async () => findGuestByExactName(await getDb(), (await params).name));
}
