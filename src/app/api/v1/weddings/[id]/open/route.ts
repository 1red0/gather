import { getDb } from "@/lib/db";
import { parseId, respond, type RouteParams } from "@/lib/http";
import { openWedding } from "@/lib/services/weddings";

export function POST(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => openWedding(await getDb(), parseId((await params).id)), { anyWedding: true });
}
