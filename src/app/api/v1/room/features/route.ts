import { getDb } from "@/server/db";
import { roomFeatureCreateSchema } from "@/shared/domain/schemas/room";
import { readJson, respond } from "@/server/http";
import { addRoomFeature } from "@/features/seating/server/room-features";

/**
 * Add something to the room
 *
 * @operationId createRoomFeature
 * @tag Room plan
 * @header openWeddingHeader
 * @body roomFeatureCreateSchema required
 * @response 200:addedRoomFeature:Done.
 * @responseSet wedding,invalid
 * @add 409:errorAnswer:The plan holds as many things as it can.
 */
export function POST(request: Request) {
  return respond(async () => addRoomFeature(await getDb(), await readJson(request, roomFeatureCreateSchema)));
}
