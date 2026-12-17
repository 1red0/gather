import { getDb } from "@/lib/db";
import { guestUpdateSchema } from "@/lib/domain/schemas";
import { parseId, readJson, respond, type RouteParams } from "@/lib/http";
import { deleteGuest, getGuest, updateGuest } from "@/lib/services/guests";

export function GET(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => getGuest(await getDb(), parseId((await params).id)));
}

export function PATCH(request: Request, { params }: RouteParams<"id">) {
  return respond(async () => {
    const id = parseId((await params).id);
    return updateGuest(await getDb(), id, await readJson(request, guestUpdateSchema));
  });
}

/** Deletes the guest and their linked plus-one. */
export function DELETE(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => deleteGuest(await getDb(), parseId((await params).id)));
}
