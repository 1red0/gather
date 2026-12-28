import { getDb } from "@/lib/db";
import { weddingBudgetSchema } from "@/lib/domain/schemas";
import { readJson, respond } from "@/lib/http";
import { getWeddingBudget, saveWeddingBudget } from "@/lib/services/event";

/**
 * Get the wedding's total budget
 *
 * @operationId getBudget
 * @tag Event
 * @header openWeddingHeader
 * @response 200:weddingBudget:Done.
 * @responseSet wedding
 */
export function GET() {
  return respond(async () => getWeddingBudget(await getDb()));
}

/**
 * Set the wedding's total budget
 *
 * An amount of null takes the budget away.
 *
 * @operationId setBudget
 * @tag Event
 * @header openWeddingHeader
 * @body weddingBudgetSchema required
 * @response 200:savedWeddingBudget:Done.
 * @responseSet wedding,invalid
 */
export function PUT(request: Request) {
  return respond(async () => saveWeddingBudget(await getDb(), await readJson(request, weddingBudgetSchema)));
}
