import { collectionRoutes } from "@/features/records/server/resource-routes";
import { otherExpensesResource } from "@/features/records/server/resources";

const routes = collectionRoutes(otherExpensesResource);

/**
 * List other expenses
 *
 * @operationId listOtherExpenses
 * @tag Other expenses
 * @query paginationSchema
 * @header openWeddingHeader
 * @response 200:otherExpense[]:Done.
 * @responseSet wedding,invalid
 */
export const GET = routes.GET;

/**
 * Add an expense
 *
 * `payments` is the whole list: left out, the payments stay as they are; keep a payment's `id` to change it. The
 * server adds BNR's exchange rate of each day. New payments need
 * the item to have a price above 0. An expense in the category `other` needs a `name` (its details).
 *
 * @operationId createOtherExpense
 * @tag Other expenses
 * @header openWeddingHeader
 * @body otherExpenseCreateSchema required
 * @response 200:otherExpense:Done.
 * @responseSet wedding,invalid
 * @add 409:errorAnswer:The payments were changed elsewhere meanwhile.
 */
export const POST = routes.POST;
