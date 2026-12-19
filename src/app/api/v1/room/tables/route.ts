import { getDb } from "@/lib/db";
import { tablePlacementSchema } from "@/lib/domain/schemas";
import { readJson, respond } from "@/lib/http";
import { clearTablePlacements, placeTables } from "@/lib/services/room";

/** Moves, turns or reshapes tables on the room plan, as one change. */
export function PUT(request: Request) {
  return respond(async () => placeTables(await getDb(), await readJson(request, tablePlacementSchema)));
}

/** Takes every table off the plan, so it is laid out afresh. */
export function DELETE() {
  return respond(async () => clearTablePlacements(await getDb()));
}
