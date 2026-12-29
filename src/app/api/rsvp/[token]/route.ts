import { runAs } from "@/server/actor";
import { RSVP_RULE, assertNotThrottled, clientAddress, noteFailure } from "@/server/auth/throttle";
import { getDb } from "@/server/db";
import { invitationResponseSchema } from "@/shared/domain/schemas/rsvp";
import { HttpError, readJson, respond, type RouteParams } from "@/server/http";
import { getInvitation, invitationEventId } from "@/features/guests/server/rsvp/invitation";
import { respondToInvitation } from "@/features/guests/server/rsvp/respond";

/*
 * Public: guests answer their invitation through a private link, without an
 * account. Unknown tokens count against the caller's network address.
 */

const PUBLIC = { public: true, actor: { userId: null, name: "RSVP link" } } as const;
const NOT_FOUND = "This RSVP link is not valid. Please ask the couple for a new one.";

async function guarded<T>(request: Request, token: string, work: () => Promise<T | null>): Promise<T> {
  const db = await getDb();
  const address = clientAddress(request);
  await assertNotThrottled(db, RSVP_RULE, address);
  const eventId = await invitationEventId(db, token);
  const result = eventId === null ? null : await runAs({ ...PUBLIC.actor, eventId }, work);
  if (result === null) {
    await noteFailure(db, RSVP_RULE, address);
    throw new HttpError(404, NOT_FOUND);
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
 * comes alone. Of `children`, `children_menus`, `plus_one` and `message`, what is left out stays as it was.
 *
 * @operationId answerInvitation
 * @tag RSVP
 * @auth none
 * @path tokenParams
 * @body invitationResponseSchema required
 * @response 200:rsvpInvitation:Done.
 * @responseSet invalid
 * @add 404:errorAnswer:The link isn't valid.
 * @add 409:errorAnswer:It is too late to answer.
 * @add 429:errorAnswer:Too many attempts from this network address. Try again in a few minutes.
 */
export function POST(request: Request, { params }: RouteParams<"token">) {
  return respond(async () => {
    const { token } = await params;
    const answer = await readJson(request, invitationResponseSchema);
    return guarded(request, token, async () => respondToInvitation(await getDb(), token, answer));
  }, PUBLIC);
}
