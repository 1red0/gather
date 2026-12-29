import { getDb } from "@/server/db";
import { inviteCreateSchema } from "@/shared/domain/schemas/weddings";
import { readJson, respond } from "@/server/http";
import { createInvite, listInvites } from "@/features/weddings/server/invites";

/**
 * List the invite links nobody used yet
 *
 * @operationId listInvites
 * @tag Members
 * @header openWeddingHeader
 * @response 200:invite[]:Done.
 * @responseSet wedding
 * @add 403:errorAnswer:Only for the wedding's admins.
 */
export function GET() {
  return respond(async () => listInvites(await getDb()));
}

/**
 * Make an invite link
 *
 * It lets one person into the wedding, once, within 7 days.
 *
 * @operationId createInvite
 * @tag Members
 * @header openWeddingHeader
 * @body inviteCreateSchema required
 * @response 200:newInvite:Done.
 * @responseSet wedding,invalid
 * @add 403:errorAnswer:Only for the wedding's admins.
 */
export function POST(request: Request) {
  return respond(async () => createInvite(await getDb(), await readJson(request, inviteCreateSchema)));
}
