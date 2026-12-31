import { getDb } from "@/server/db";
import { parseId, readJson, respond, type RouteParams } from "@/server/http";
import { endOffer, listNextOwners, offerWedding, takeOffered } from "@/features/weddings/server/hand-over";
import { weddingOfferSchema } from "@/shared/domain/schemas/weddings";

/**
 * List who could take over a wedding
 *
 * Its members who use a password of their own and aren't blocked.
 *
 * @operationId listNextOwners
 * @tag Weddings
 * @path idParams
 * @response 200:nextOwner[]:Done.
 * @responseSet account,invalid
 * @add 403:errorAnswer:Only for the wedding's owner.
 * @add 404:errorAnswer:No such wedding.
 */
export function GET(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => listNextOwners(await getDb(), parseId((await params).id)), { anyWedding: true });
}

/**
 * Offer a wedding to one of its members
 *
 * They own it once they take it. From the master account it is theirs at once. The body repeats the wedding's name.
 *
 * @operationId offerWedding
 * @tag Weddings
 * @path idParams
 * @body weddingOfferSchema required
 * @response 200:wedding:Done.
 * @responseSet account,invalid
 * @add 403:errorAnswer:Only for the wedding's owner.
 * @add 404:errorAnswer:No such wedding.
 * @add 409:errorAnswer:They own as many weddings as they may; or can't own one; or it is yourself.
 */
export function POST(request: Request, { params }: RouteParams<"id">) {
  return respond(
    async () => offerWedding(await getDb(), parseId((await params).id), await readJson(request, weddingOfferSchema)),
    { anyWedding: true },
  );
}

/**
 * Take a wedding that was offered to you
 *
 * @operationId takeOfferedWedding
 * @tag Weddings
 * @path idParams
 * @response 200:wedding:Done.
 * @responseSet account,invalid
 * @add 404:errorAnswer:No such wedding.
 * @add 409:errorAnswer:It is no longer offered to you; or you own as many weddings as you may.
 */
export function PUT(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => takeOffered(await getDb(), parseId((await params).id)), { anyWedding: true });
}

/**
 * Take back or turn down the offer of a wedding
 *
 * @operationId endWeddingOffer
 * @tag Weddings
 * @path idParams
 * @response 200:wedding:Done.
 * @responseSet account,invalid
 * @add 403:errorAnswer:Only for the wedding's owner and who it was offered to.
 * @add 404:errorAnswer:No such wedding.
 */
export function DELETE(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => endOffer(await getDb(), parseId((await params).id)), { anyWedding: true });
}
