import { getDb } from "@/server/db";
import { memberUpdateSchema } from "@/shared/domain/schemas/weddings";
import { parseId, readJson, respond, type RouteParams } from "@/server/http";
import { removeMember, updateMember } from "@/features/weddings/server/members";

/**
 * Change what a member may do
 *
 * @operationId updateMember
 * @tag Members
 * @path idParams
 * @header openWeddingHeader
 * @body memberUpdateSchema required
 * @response 200:member:Done.
 * @responseSet wedding,invalid
 * @add 403:errorAnswer:Only for the wedding's admins.
 * @add 404:errorAnswer:No such member.
 * @add 409:errorAnswer:It is your own access or the owner's.
 */
export function PATCH(request: Request, { params }: RouteParams<"id">) {
  return respond(async () =>
    updateMember(await getDb(), parseId((await params).id), await readJson(request, memberUpdateSchema)),
  );
}

/**
 * Take someone out of the wedding
 *
 * @operationId removeMember
 * @tag Members
 * @path idParams
 * @header openWeddingHeader
 * @response 200:ok:Done.
 * @responseSet wedding,invalid
 * @add 403:errorAnswer:Only for the wedding's admins.
 * @add 404:errorAnswer:No such member.
 * @add 409:errorAnswer:It is yourself or the owner.
 */
export function DELETE(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => removeMember(await getDb(), parseId((await params).id)));
}
