import { INVITE_RULE, assertNotThrottled, clientAddress, noteFailure } from "@/lib/auth/throttle";
import { getSessionUser, readSessionToken } from "@/lib/auth/session";
import { getDb, type DB } from "@/lib/db";
import { HttpError, respond, type RouteParams } from "@/lib/http";
import { acceptInvite, getInvitation } from "@/lib/services/invites";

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

/** What the link is for, signed in or not. Looking at it doesn't use it up. */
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

/** The signed-in person joins the wedding, which uses the link up. */
export function POST(request: Request, { params }: RouteParams<"token">) {
  return respond(
    async () => {
      const { token } = await params;
      return guarded(request, (db) => acceptInvite(db, token));
    },
    { anyWedding: true },
  );
}
