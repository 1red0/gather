import { getDb } from "@/lib/db";
import { roomFeatureUpdateSchema } from "@/lib/domain/schemas";
import { parseId, readJson, respond, type RouteParams } from "@/lib/http";
import { deleteRoomFeature, updateRoomFeature } from "@/lib/services/room";

export function PATCH(request: Request, { params }: RouteParams<"id">) {
  return respond(async () => {
    const id = parseId((await params).id);
    return updateRoomFeature(await getDb(), id, await readJson(request, roomFeatureUpdateSchema));
  });
}

export function DELETE(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => deleteRoomFeature(await getDb(), parseId((await params).id)));
}
