import { getDb } from "@/lib/db";
import { storageLimitSchema } from "@/lib/domain/schemas";
import { parseId, readJson, respond, type RouteParams } from "@/lib/http";
import { setStorageLimit } from "@/lib/services/storage";

/**
 * Change how much a wedding's receipts may take
 *
 * @operationId setWeddingStorage
 * @tag Storage
 * @path idParams
 * @body storageLimitSchema required
 * @response 200:storageOverview:Done.
 * @responseSet account,invalid
 * @add 403:errorAnswer:Only for the master account.
 * @add 404:errorAnswer:No such wedding.
 */
export function PUT(request: Request, { params }: RouteParams<"id">) {
  return respond(
    async () =>
      setStorageLimit(
        await getDb(),
        parseId((await params).id),
        (await readJson(request, storageLimitSchema)).limit_mb,
      ),
    { anyWedding: true },
  );
}
