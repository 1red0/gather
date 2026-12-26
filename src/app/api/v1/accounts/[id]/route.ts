import { getDb } from "@/lib/db";
import { parseId, respond, type RouteParams } from "@/lib/http";
import { deleteAccount } from "@/lib/services/accounts";

export function DELETE(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => deleteAccount(await getDb(), parseId((await params).id)), { anyWedding: true });
}
