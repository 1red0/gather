import { refuse } from "@/shared/errors";
import { RSVP_ACTOR } from "@/shared/domain/history";
import { runAs } from "@/server/actor";
import { RSVP_RULE, assertNotThrottled, clientAddress, noteFailure } from "@/server/auth/throttle";
import { getDb } from "@/server/db";
import { invitationResponseSchema } from "@/shared/domain/schemas/rsvp";
import { readJson, respond, type RouteParams } from "@/server/http";
import { getInvitation, invitationEventId } from "@/features/guests/server/rsvp/invitation";
import { respondToInvitation } from "@/features/guests/server/rsvp/respond";

/*
 * Public: guests answer their invitation through a private link, without an
 * account. Unknown tokens count against the caller's network address.
 */

const PUBLIC = { public: true, actor: { userId: null, name: RSVP_ACTOR } } as const;
async function guarded<T>(request: Request, token: string, work: () => Promise<T | null>): Promise<T> {
  const db = await getDb();
  const address = clientAddress(request);
  await assertNotThrottled(db, RSVP_RULE, address);
  const eventId = await invitationEventId(db, token);
  const result = eventId === null ? null : await runAs({ ...PUBLIC.actor, eventId }, work);
  if (result === null) {
    await noteFailure(db, RSVP_RULE, address);
    throw refuse(404, "rsvpLinkNotValid");
  }
  return result;
}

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
 * @add 429:errorAnswer:Too many attempts from this network address. Try again in a few minutes.
 */
export function GET(request: Request, { params }: RouteParams<"token">) {
  return respond(async () => {
    const { token } = await params;
    return guarded(request, token, async () => getInvitation(await getDb(), token));
  }, PUBLIC);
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
 * @add 429:errorAnswer:Too many attempts from this network address. Try again in a few minutes.
 */
export function POST(request: Request, { params }: RouteParams<"token">) {
  return respond(async () => {
    const { token } = await params;
    const answer = await readJson(request, invitationResponseSchema);
    return guarded(request, token, async () => respondToInvitation(await getDb(), token, answer));
  }, PUBLIC);
}
