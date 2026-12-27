import { getDb } from "@/lib/db";
import { inviteCreateSchema } from "@/lib/domain/schemas";
import { readJson, respond } from "@/lib/http";
import { createInvite, listInvites } from "@/lib/services/invites";

/** Links that invite people to the open wedding. Only for its admins, like /members. */
export function GET() {
  return respond(async () => listInvites(await getDb()));
}

export function POST(request: Request) {
  return respond(async () => createInvite(await getDb(), await readJson(request, inviteCreateSchema)));
}
