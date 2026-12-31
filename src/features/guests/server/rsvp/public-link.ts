import { RSVP_ACTOR } from "@/shared/domain/history";
import { runAs } from "@/server/actor";
import { RSVP_RULE, assertNotThrottled, clientAddress, noteFailure } from "@/server/auth/throttle";
import { getDb } from "@/server/db";
import { refuse } from "@/shared/errors";

import { weddingOfLink } from "./invitation";

/** How the routes behind a guest's link answer: without an account, under a name of their own in the history. */
export const RSVP_LINK = { public: true, actor: { userId: null, name: RSVP_ACTOR } } as const;

/** Does the work in the wedding the link belongs to. Unknown tokens count against the caller's network address. */
export async function onLink<T>(request: Request, token: string, work: () => Promise<T | null>): Promise<T> {
  const db = await getDb();
  const address = clientAddress(request);
  await assertNotThrottled(db, RSVP_RULE, address);
  const wedding = await weddingOfLink(db, token);
  if (wedding && wedding.cancelled_at !== null) throw refuse(410, "weddingNotHappening");
  const result = wedding ? await runAs({ ...RSVP_LINK.actor, eventId: wedding.id }, work) : null;
  if (result === null) {
    await noteFailure(db, RSVP_RULE, address);
    throw refuse(404, "rsvpLinkNotValid");
  }
  return result;
}
