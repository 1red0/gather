import { runAs } from "@/lib/audit";
import { RSVP_RULE, assertNotThrottled, clientAddress, noteFailure } from "@/lib/auth/throttle";
import { getDb } from "@/lib/db";
import { invitationResponseSchema } from "@/lib/domain/schemas";
import { HttpError, readJson, respond, type RouteParams } from "@/lib/http";
import { getInvitation, invitationEventId, respondToInvitation } from "@/lib/services/guests";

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

export function GET(request: Request, { params }: RouteParams<"token">) {
  return respond(async () => {
    const { token } = await params;
    return guarded(request, token, async () => getInvitation(await getDb(), token));
  }, PUBLIC);
}

export function POST(request: Request, { params }: RouteParams<"token">) {
  return respond(async () => {
    const { token } = await params;
    const answer = await readJson(request, invitationResponseSchema);
    return guarded(request, token, async () => respondToInvitation(await getDb(), token, answer));
  }, PUBLIC);
}
