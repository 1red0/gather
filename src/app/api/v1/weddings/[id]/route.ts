import { getDb } from "@/server/db";
import { weddingNameSchema } from "@/shared/domain/schemas/weddings";
import { parseId, readJson, respond, type RouteParams } from "@/server/http";
import { deleteWedding, renameWedding } from "@/features/weddings/server/weddings";

/**
 * Rename a wedding
 *
 * @operationId renameWedding
 * @tag Weddings
 * @path idParams
 * @body weddingNameSchema required
 * @response 200:wedding:Done.
 * @responseSet account,invalid
 * @add 403:errorAnswer:Only for the wedding's admins.
 * @add 404:errorAnswer:No such wedding.
 */
export function PATCH(request: Request, { params }: RouteParams<"id">) {
  return respond(
    async () =>
      renameWedding(await getDb(), parseId((await params).id), (await readJson(request, weddingNameSchema)).name),
    { anyWedding: true },
  );
}

/**
 * Delete a wedding
 *
 * For good, with its plan, history and files. The body repeats its name.
 *
 * @operationId deleteWedding
 * @tag Weddings
 * @path idParams
 * @response 200:ok:Done.
 * @responseSet account,invalid
 * @add 403:errorAnswer:Only for the wedding's owner.
 * @add 404:errorAnswer:No such wedding.
 * @add 502:errorAnswer:Its files could not be deleted. Nothing was.
 * @openapi-override {"requestBody":{"required":true,"content":{"application/json":{"schema":{"$ref":"#/components/schemas/weddingNameSchema"}}}}}
 */
export function DELETE(request: Request, { params }: RouteParams<"id">) {
  return respond(
    async () =>
      deleteWedding(await getDb(), parseId((await params).id), (await readJson(request, weddingNameSchema)).name),
    { anyWedding: true },
  );
}
