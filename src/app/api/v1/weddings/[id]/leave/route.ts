import { getDb } from "@/server/db";
import { parseId, respond, type RouteParams } from "@/server/http";
import { leaveWedding } from "@/features/weddings/server/weddings";

/**
 * Leave a wedding
 *
 * @operationId leaveWedding
 * @tag Weddings
 * @path idParams
 * @response 200:ok:Done.
 * @responseSet account,invalid
 * @add 404:errorAnswer:No such wedding.
 * @add 409:errorAnswer:You own it or are its only admin or aren't a member.
 */
export function POST(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => leaveWedding(await getDb(), parseId((await params).id)), { anyWedding: true });
}
