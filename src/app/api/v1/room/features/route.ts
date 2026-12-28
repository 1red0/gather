import { getDb } from "@/lib/db";
import { roomFeatureCreateSchema } from "@/lib/domain/schemas";
import { readJson, respond } from "@/lib/http";
import { addRoomFeature } from "@/lib/services/room";

/**
 * Add something to the room
 *
 * @operationId createRoomFeature
 * @tag Room plan
 * @header openWeddingHeader
 * @body roomFeatureCreateSchema required
 * @response 200:savedRoomFeature:Done.
 * @responseSet wedding,invalid
 * @add 409:errorAnswer:The plan holds as many things as it can.
 */
export function POST(request: Request) {
  return respond(async () => addRoomFeature(await getDb(), await readJson(request, roomFeatureCreateSchema)));
}
