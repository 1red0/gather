import { getDb } from "@/server/db";
import { memberCreateSchema } from "@/shared/domain/schemas/weddings";
import { readJson, respond } from "@/server/http";
import { addMember, listMembers } from "@/features/weddings/server/members";

/**
 * List the wedding's members
 *
 * @operationId listMembers
 * @tag Members
 * @header openWeddingHeader
 * @response 200:member[]:Done.
 * @responseSet wedding
 * @add 403:errorAnswer:Only for the wedding's admins.
 */
export function GET() {
  return respond(async () => listMembers(await getDb()));
}

/**
 * Add someone by username
 *
 * Makes an account with a temporary password. For a username that has an account, `existing_account: true` confirms
 * it is the person meant.
 *
 * @operationId addMember
 * @tag Members
 * @header openWeddingHeader
 * @body memberCreateSchema required
 * @response 200:addedMember:Done.
 * @responseSet wedding,invalid
 * @add 403:errorAnswer:Only for the master account.
 * @add 404:errorAnswer:`existing_account` is true but there is no such account.
 * @add 409:errorAnswer:The username has an account or is a member already.
 */
export function POST(request: Request) {
  return respond(async () => addMember(await getDb(), await readJson(request, memberCreateSchema)));
}
