import { getDb } from "@/server/db";
import { roomSizeSchema } from "@/shared/domain/schemas/room";
import { readJson, respond } from "@/server/http";
import { getRoomPlan, saveRoomSize } from "@/features/seating/server/room";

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
 * What stands at a wall stays at that wall, and nothing is left outside: the
 * tables and things that have to move do so in the same change.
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
