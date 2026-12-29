import { getDb } from "@/server/db";
import { invitationSchema } from "@/shared/domain/schemas/appearance";
import { readJson, respond } from "@/server/http";
import { getInvitationSettings, saveInvitationSettings } from "@/features/event/server/invitation-settings";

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
