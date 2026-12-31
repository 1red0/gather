import { getDb } from "@/server/db";
import { firstStepsSchema } from "@/shared/domain/schemas/event";
import { readJson, respond } from "@/server/http";
import { getFirstSteps, hideFirstSteps } from "@/features/dashboard/server/first-steps";

/**
 * Get which first steps of a new wedding are done
 *
 * @operationId getFirstSteps
 * @tag Event
 * @header openWeddingHeader
 * @response 200:firstSteps:Done.
 * @responseSet wedding
 */
export function GET() {
  return respond(async () => getFirstSteps(await getDb()));
}

/**
 * Hide the list of first steps, or show it again
 *
 * @operationId setFirstSteps
 * @tag Event
 * @header openWeddingHeader
 * @body firstStepsSchema required
 * @response 200:savedFirstSteps:Done.
 * @responseSet wedding,invalid
 */
export function PUT(request: Request) {
  return respond(async () => hideFirstSteps(await getDb(), await readJson(request, firstStepsSchema)));
}
