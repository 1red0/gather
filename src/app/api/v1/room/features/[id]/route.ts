import { getDb } from "@/server/db";
import { roomFeatureUpdateSchema } from "@/shared/domain/schemas/room";
import { parseId, readJson, respond, type RouteParams } from "@/server/http";
import { deleteRoomFeature, updateRoomFeature } from "@/features/seating/server/room-features";

/**
 * Change something in the room
 *
 * @operationId updateRoomFeature
 * @tag Room plan
 * @path idParams
 * @header openWeddingHeader
 * @body roomFeatureUpdateSchema required
 * @response 200:savedRoomFeature:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such thing in the room.
 */
export function PATCH(request: Request, { params }: RouteParams<"id">) {
  return respond(async () => {
    const id = parseId((await params).id);
    return updateRoomFeature(await getDb(), id, await readJson(request, roomFeatureUpdateSchema));
  });
}

/**
 * Remove something from the room
 *
 * @operationId deleteRoomFeature
 * @tag Room plan
 * @path idParams
 * @header openWeddingHeader
 * @response 200:okWithChange:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such thing in the room.
 */
export function DELETE(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => deleteRoomFeature(await getDb(), parseId((await params).id)));
}
