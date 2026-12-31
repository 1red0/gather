import { getDb } from "@/server/db";
import { tasksCreateSchema } from "@/shared/domain/schemas/tasks";
import { readJson, respond } from "@/server/http";
import { addTasks } from "@/features/tasks/server/add-tasks";

/**
 * Add several tasks at once
 *
 * They are one change in the history.
 *
 * @operationId createTasks
 * @tag Tasks
 * @header newRecordHeaders
 * @body tasksCreateSchema required
 * @response 200:addedTasks:Done.
 * @responseSet wedding,invalid
 */
export function POST(request: Request) {
  return respond(async () => addTasks(await getDb(), (await readJson(request, tasksCreateSchema)).tasks));
}
