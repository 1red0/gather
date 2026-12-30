import { requireBudget } from "@/server/budget-access";
import { getDb } from "@/server/db";
import { weddingBudgetSchema } from "@/shared/domain/schemas/event";
import { readJson, respond } from "@/server/http";
import { getWeddingBudget, saveWeddingBudget } from "@/features/event/server/wedding-budget";

/**
 * Get the wedding's total budget
 *
 * @operationId getBudget
 * @tag Event
 * @header openWeddingHeader
 * @response 200:weddingBudget:Done.
 * @responseSet wedding
 * @add 403:errorAnswer:They may not see the budget.
 */
export function GET() {
  return respond(async () => {
    requireBudget();
    return getWeddingBudget(await getDb());
  });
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
 * @add 403:errorAnswer:They may not see or change the budget.
 */
export function PUT(request: Request) {
  return respond(async () => {
    requireBudget();
    return saveWeddingBudget(await getDb(), await readJson(request, weddingBudgetSchema));
  });
}
