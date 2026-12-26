import { getDb } from "@/lib/db";
import { weddingNameSchema } from "@/lib/domain/schemas";
import { parseId, readJson, respond, type RouteParams } from "@/lib/http";
import { deleteWedding, renameWedding } from "@/lib/services/weddings";

export function PATCH(request: Request, { params }: RouteParams<"id">) {
  return respond(async () => renameWedding(await getDb(), parseId((await params).id), (await readJson(request, weddingNameSchema)).name), { anyWedding: true });
}

/** Deletes a wedding for good; the body repeats its name. */
export function DELETE(request: Request, { params }: RouteParams<"id">) {
  return respond(async () => deleteWedding(await getDb(), parseId((await params).id), (await readJson(request, weddingNameSchema)).name), { anyWedding: true });
}
