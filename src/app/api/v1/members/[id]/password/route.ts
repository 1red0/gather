import { getDb } from "@/lib/db";
import { parseId, respond, type RouteParams } from "@/lib/http";
import { resetMemberPassword } from "@/lib/services/members";

/** A new temporary password, for someone who lost theirs. */
export function POST(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => resetMemberPassword(await getDb(), parseId((await params).id)));
}
