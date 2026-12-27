import { getDb } from "@/lib/db";
import { parseId, respond, type RouteParams } from "@/lib/http";
import { cancelInvite } from "@/lib/services/invites";

export function DELETE(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => cancelInvite(await getDb(), parseId((await params).id)));
}
