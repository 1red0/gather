import { getDb } from "@/lib/db";
import { invitationSchema } from "@/lib/domain/schemas";
import { readJson, respond } from "@/lib/http";
import { getInvitationSettings, saveInvitationSettings } from "@/lib/services/event";

/** The invitation guests' RSVP links open with, and names to start from. */
export function GET() {
  return respond(async () => getInvitationSettings(await getDb()));
}

/** Replaces it; answers with the history entry to undo it by. */
export function PUT(request: Request) {
  return respond(async () => saveInvitationSettings(await getDb(), await readJson(request, invitationSchema)));
}
