import { getDb } from "@/server/db";
import { tablePlacementSchema } from "@/shared/domain/schemas/room";
import { readJson, respond } from "@/server/http";
import { clearTablePlacements, placeTables } from "@/features/seating/server/room";

/**
 * Move, turn or reshape tables on the plan
 *
 * Positions are the tables' centres, in metres from the room's top-left corner. Tables that no longer exist are left
 * out. `unplaced` and `room` only fill in what nobody has saved yet, so an older screen can't move the rest of the plan
 * back.
 *
 * @operationId placeTables
 * @tag Room plan
 * @header openWeddingHeader
 * @body tablePlacementSchema required
 * @response 200:placedTables:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:None of the tables exists any more.
 */
export function PUT(request: Request) {
  return respond(async () => placeTables(await getDb(), await readJson(request, tablePlacementSchema)));
}

/**
 * Take every table off the plan
 *
 * @operationId clearTablePlaces
 * @tag Room plan
 * @header openWeddingHeader
 * @response 200:okWithChange:Done.
 * @responseSet wedding
 */
export function DELETE() {
  return respond(async () => clearTablePlacements(await getDb()));
}
