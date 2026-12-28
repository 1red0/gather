import { getDb } from "@/lib/db";
import { invitationSchema } from "@/lib/domain/schemas";
import { readJson, respond } from "@/lib/http";
import { getInvitationSettings, saveInvitationSettings } from "@/lib/services/event";

/**
 * Get the invitation RSVP links open with
 *
 * @operationId getInvitationSettings
 * @tag RSVP
 * @header openWeddingHeader
 * @response 200:invitationSettings:Done.
 * @responseSet wedding
 */
export function GET() {
  return respond(async () => getInvitationSettings(await getDb()));
}

/**
 * Change the invitation RSVP links open with
 *
 * Replaces all of it. `names` is needed with a `design`.
 *
 * @operationId setInvitationSettings
 * @tag RSVP
 * @header openWeddingHeader
 * @body invitationSchema required
 * @response 200:savedInvitation:Done.
 * @responseSet wedding,invalid
 */
export function PUT(request: Request) {
  return respond(async () => saveInvitationSettings(await getDb(), await readJson(request, invitationSchema)));
}
