import { cancelWedding, restoreWedding } from "@/features/weddings/server/cancelling";
import { getDb } from "@/server/db";
import { parseId, respond, type RouteParams } from "@/server/http";

/**
 * Cancel a wedding
 *
 * Its plan can then only be read, its RSVP links say that it no longer takes place, and it is deleted 30 days later.
 *
 * @operationId cancelWedding
 * @tag Weddings
 * @path idParams
 * @response 200:wedding:Done.
 * @responseSet account,invalid
 * @add 403:errorAnswer:Only for the wedding's owner.
 * @add 404:errorAnswer:No such wedding.
 */
export function POST(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => cancelWedding(await getDb(), parseId((await params).id)), { anyWedding: true });
}

/**
 * Take the cancelling of a wedding back
 *
 * @operationId restoreWedding
 * @tag Weddings
 * @path idParams
 * @response 200:wedding:Done.
 * @responseSet account,invalid
 * @add 403:errorAnswer:Only for the wedding's owner.
 * @add 404:errorAnswer:No such wedding.
 */
export function DELETE(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => restoreWedding(await getDb(), parseId((await params).id)), { anyWedding: true });
}
