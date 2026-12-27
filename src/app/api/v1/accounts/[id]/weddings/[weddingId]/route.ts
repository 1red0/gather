import { getDb } from "@/lib/db";
import { accountAccessSchema } from "@/lib/domain/schemas";
import { parseId, readJson, respond, type RouteParams } from "@/lib/http";
import { giveAccess, takeAccess } from "@/lib/services/accounts";

type Params = RouteParams<"id" | "weddingId">;

const ids = async ({ params }: Params) => {
  const { id, weddingId } = await params;
  return [parseId(id), parseId(weddingId, "weddingId")] as const;
};

/** What an account may do in a wedding, set by the master account. */
export function PUT(request: Request, context: Params) {
  return respond(async () => giveAccess(await getDb(), ...(await ids(context)), (await readJson(request, accountAccessSchema)).role), { anyWedding: true });
}

export function DELETE(_request: Request, context: Params) {
  return respond(async () => takeAccess(await getDb(), ...(await ids(context))), { anyWedding: true });
}
