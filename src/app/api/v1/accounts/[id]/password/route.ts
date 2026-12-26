import { getDb } from "@/lib/db";
import { parseId, respond, type RouteParams } from "@/lib/http";
import { resetAccountPassword } from "@/lib/services/accounts";

export function POST(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => resetAccountPassword(await getDb(), parseId((await params).id)), { anyWedding: true });
}
