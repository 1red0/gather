import { getDb } from "@/server/db";
import { eventMoveSchema } from "@/shared/domain/schemas/event";
import { readJson, respond } from "@/server/http";
import { moveWedding } from "@/features/event/server/move";

/**
 * Move the wedding to another date
 *
 * Replaces when and where the wedding is, as PUT /event does. The due dates still ahead can move by as many days,
 * and the guests who answered can be asked again. All of it is one change in the history.
 *
 * @operationId moveEvent
 * @tag Event
 * @header openWeddingHeader
 * @body eventMoveSchema required
 * @response 200:movedEvent:Done.
 * @responseSet wedding,invalid
 */
export function POST(request: Request) {
  return respond(async () => moveWedding(await getDb(), await readJson(request, eventMoveSchema)));
}
