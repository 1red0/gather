import { itemRoutes } from "@/features/records/server/resource-routes";
import { otherExpensesResource } from "@/features/records/server/resources";

const routes = itemRoutes(otherExpensesResource);

/**
 * Get an expense
 *
 * @operationId getOtherExpense
 * @tag Other expenses
 * @path idParams
 * @header openWeddingHeader
 * @response 200:otherExpense:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such expense.
 */
export const GET = routes.GET;

/**
 * Change an expense
 *
 * Fields left out stay as they are. `payments` is the whole list: left out, the payments stay as they are; keep a
 * payment's `id` to change it. The server adds BNR's exchange rate of each day. New payments need
 * the item to have a price above 0. An expense in the category `other`
 * needs a `name` (its details).
 *
 * @operationId updateOtherExpense
 * @tag Other expenses
 * @path idParams
 * @header openWeddingHeader
 * @body otherExpenseUpdateSchema required
 * @response 200:otherExpense:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such expense.
 * @add 409:errorAnswer:The payments were changed elsewhere meanwhile.
 */
export const PATCH = routes.PATCH;

/**
 * Delete an expense
 *
 * @operationId deleteOtherExpense
 * @tag Other expenses
 * @path idParams
 * @header openWeddingHeader
 * @response 200:deleted:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such expense.
 */
export const DELETE = routes.DELETE;
