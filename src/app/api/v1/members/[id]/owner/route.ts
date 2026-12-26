import { getDb } from "@/lib/db";
import { parseId, respond, type RouteParams } from "@/lib/http";
import { handOver } from "@/lib/services/members";

/** Hands the open wedding over to this member. Only for its owner. */
export function POST(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => handOver(await getDb(), parseId((await params).id)));
}
