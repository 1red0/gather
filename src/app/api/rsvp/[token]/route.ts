import { getDb } from "@/server/db";
import { invitationResponseSchema } from "@/shared/domain/schemas/rsvp";
import { readJson, respond, type RouteParams } from "@/server/http";
import { getInvitation } from "@/features/guests/server/rsvp/invitation";
import { onLink, RSVP_LINK } from "@/features/guests/server/rsvp/public-link";
import { respondToInvitation } from "@/features/guests/server/rsvp/respond";

/*
 * Public: guests answer their invitation through a private link, without an
 * account. Unknown tokens count against the caller's network address.
 */

/**
 * Get the invitation behind an RSVP link
 *
 * @operationId getInvitation
 * @tag RSVP
 * @auth none
 * @path tokenParams
 * @response 200:rsvpInvitation:Done.
 * @responseSet invalid
 * @add 404:errorAnswer:The link isn't valid.
 * @add 410:errorAnswer:The wedding was cancelled.
 * @add 429:errorAnswer:Too many attempts from this network address. Try again in a few minutes.
 */
export function GET(request: Request, { params }: RouteParams<"token">) {
  return respond(async () => {
    const { token } = await params;
    return onLink(request, token, async () => getInvitation(await getDb(), token));
  }, RSVP_LINK);
}

/**
 * Answer an invitation
 *
 * `status` is for the party and `ceremonies` for the church and City Hall. `menus` is keyed by guest id. `coming` has
 * the ids of those who come, and the others answer no; left out, everyone comes. `plus_one` is for one person who
 * comes alone. Of `children`, `children_menus`, `plus_one` and `message`, what is left out stays as it was. Send the
 * `responded_at` you got with the invitation as `seen_responded_at`, so that an answer given meanwhile isn't replaced
 * unseen.
 *
 * @operationId answerInvitation
 * @tag RSVP
 * @auth none
 * @path tokenParams
 * @body invitationResponseSchema required
 * @response 200:rsvpInvitation:Done.
 * @responseSet invalid
 * @add 404:errorAnswer:The link isn't valid.
 * @add 409:errorAnswer:It is too late to answer or someone else has answered meanwhile.
 * @add 410:errorAnswer:The wedding was cancelled.
 * @add 429:errorAnswer:Too many attempts from this network address. Try again in a few minutes.
 */
export function POST(request: Request, { params }: RouteParams<"token">) {
  return respond(async () => {
    const { token } = await params;
    const answer = await readJson(request, invitationResponseSchema);
    return onLink(request, token, async () => respondToInvitation(await getDb(), token, answer));
  }, RSVP_LINK);
}
