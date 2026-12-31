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
 * @add 404:errorAnswer:No such wedding.
 * @add 403:errorAnswer:Only for the wedding's owner.
 */
export function POST(_request: Request, { params }: RouteParams<"id">) {
  const cancelled = async () => cancelWedding(await getDb(), parseId((await params).id));
  return respond(cancelled, { anyWedding: true });
}

/**
 * Take the cancelling of a wedding back
 *
 * @operationId restoreWedding
 * @tag Weddings
 * @path idParams
 * @response 200:wedding:Done.
 * @responseSet account,invalid
 * @add 404:errorAnswer:No such wedding.
 * @add 403:errorAnswer:Only for the wedding's owner.
 */
export function DELETE(_request: Request, { params }: RouteParams<"id">) {
  const restored = async () => restoreWedding(await getDb(), parseId((await params).id));
  return respond(restored, { anyWedding: true });
}
