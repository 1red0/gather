import { getDb } from "@/lib/db";
import { storageLimitSchema } from "@/lib/domain/schemas";
import { parseId, readJson, respond, type RouteParams } from "@/lib/http";
import { setStorageLimit } from "@/lib/services/storage";

/** Changes how much a wedding's receipts may take; the master account only. */
export function PUT(request: Request, { params }: RouteParams<"id">) {
  return respond(async () => setStorageLimit(await getDb(), parseId((await params).id), (await readJson(request, storageLimitSchema)).limit_mb), { anyWedding: true });
}
