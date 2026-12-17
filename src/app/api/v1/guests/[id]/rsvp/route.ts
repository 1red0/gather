import { getDb } from "@/lib/db";
import { guestRsvpUpdateSchema } from "@/lib/domain/schemas";
import { parseId, readJson, respond, type RouteParams } from "@/lib/http";
import { updateGuestRsvp } from "@/lib/services/guests";

export function PATCH(request: Request, { params }: RouteParams<"id">) {
  return respond(async () => {
    const id = parseId((await params).id);
    const { status } = await readJson(request, guestRsvpUpdateSchema);
    return updateGuestRsvp(await getDb(), id, status);
  });
}
