import { getDb } from "@/lib/db";
import { guestPartnerAssignmentSchema } from "@/lib/domain/schemas";
import { parseId, readJson, respond, type RouteParams } from "@/lib/http";
import { assignGuestPartner, removeGuestPartner } from "@/lib/services/guests";

/** Pairs the guest with an existing guest or a new one. */
export function PATCH(request: Request, { params }: RouteParams<"id">) {
  return respond(async () => {
    const id = parseId((await params).id);
    return assignGuestPartner(await getDb(), id, await readJson(request, guestPartnerAssignmentSchema));
  });
}

/** Unlinks the guest from their plus-one; both guests are kept. */
export function DELETE(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => removeGuestPartner(await getDb(), parseId((await params).id)));
}
