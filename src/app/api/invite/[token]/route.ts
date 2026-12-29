import { INVITE_RULE, assertNotThrottled, clientAddress, noteFailure } from "@/server/auth/throttle";
import { getSessionUser, readSessionToken } from "@/server/auth/session";
import { getDb, type DB } from "@/server/db";
import { HttpError, respond, type RouteParams } from "@/server/http";
import { acceptInvite, getInvitation } from "@/features/weddings/server/invites";

const NOT_FOUND = "This invitation was already used, was cancelled or has expired. Ask for a new link.";

/** Links that don't work count against the caller's network address. */
async function guarded<T>(request: Request, work: (db: DB) => Promise<T | null>): Promise<T> {
  const db = await getDb();
  const address = clientAddress(request);
  await assertNotThrottled(db, INVITE_RULE, address);
  const result = await work(db);
  if (result === null) {
    await noteFailure(db, INVITE_RULE, address);
    throw new HttpError(404, NOT_FOUND);
  }
  return result;
}

/**
 * Get what an invite link is for
 *
 * Looking at it doesn't use it up.
 *
 * @operationId getInvite
 * @tag Members
 * @auth none
 * @path tokenParams
 * @response 200:invitePreview:Done.
 * @responseSet invalid
 * @add 404:errorAnswer:The link was already used or cancelled or has expired.
 * @add 429:errorAnswer:Too many attempts from this network address. Try again in a few minutes.
 */
export function GET(request: Request, { params }: RouteParams<"token">) {
  return respond(
    async () => {
      const { token } = await params;
      return guarded(request, async (db) => {
        const session = await readSessionToken();
        return getInvitation(db, token, session ? await getSessionUser(db, session) : null);
      });
    },
    { public: true },
  );
}

/**
 * Join a wedding through an invite link
 *
 * Uses the link up and opens the wedding.
 *
 * @operationId acceptInvite
 * @tag Members
 * @path tokenParams
 * @response 200:openedWedding:Done.
 * @responseSet account,invalid
 * @add 404:errorAnswer:The link was already used or cancelled or has expired.
 * @add 409:errorAnswer:You can open this wedding already.
 * @add 429:errorAnswer:Too many attempts from this network address. Try again in a few minutes.
 */
export function POST(request: Request, { params }: RouteParams<"token">) {
  return respond(
    async () => {
      const { token } = await params;
      return guarded(request, (db) => acceptInvite(db, token));
    },
    { anyWedding: true },
  );
}
