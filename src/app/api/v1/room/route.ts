import { getDb } from "@/lib/db";
import { roomSizeSchema } from "@/lib/domain/schemas";
import { readJson, respond } from "@/lib/http";
import { getRoomPlan, saveRoomSize } from "@/lib/services/room";

/**
 * Get the room and the things in it
 *
 * The tables, with their places, come from `/api/v1/tables`.
 *
 * @operationId getRoom
 * @tag Room plan
 * @header openWeddingHeader
 * @response 200:roomPlan:Done.
 * @responseSet wedding
 */
export function GET() {
  return respond(async () => getRoomPlan(await getDb()));
}

/**
 * Change the room's size
 *
 * @operationId setRoomSize
 * @tag Room plan
 * @header openWeddingHeader
 * @body roomSizeSchema required
 * @response 200:savedRoomPlan:Done.
 * @responseSet wedding,invalid
 */
export function PUT(request: Request) {
  return respond(async () => saveRoomSize(await getDb(), await readJson(request, roomSizeSchema)));
}
