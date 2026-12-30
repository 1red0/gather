import { itemRoutes } from "@/features/records/server/resource-routes";
import { entertainmentsResource } from "@/features/records/server/resources";

const routes = itemRoutes(entertainmentsResource);

/**
 * Get an entertainment service
 *
 * @operationId getEntertainment
 * @tag Entertainment
 * @path idParams
 * @header openWeddingHeader
 * @response 200:entertainment:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such entertainment service.
 */
export const GET = routes.GET;

/**
 * Change an entertainment service
 *
 * Fields left out stay as they are. `payments` is the whole list: left out, the payments stay as they are; keep a
 * payment's `id` to change it. The server adds BNR's exchange rate of each day. New payments need
 * the item to have a price above 0.
 *
 * @operationId updateEntertainment
 * @tag Entertainment
 * @path idParams
 * @header openWeddingHeader
 * @body entertainmentUpdateSchema required
 * @response 200:entertainment:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such entertainment service.
 * @add 409:errorAnswer:The payments were changed elsewhere meanwhile.
 */
export const PATCH = routes.PATCH;

/**
 * Delete an entertainment service
 *
 * @operationId deleteEntertainment
 * @tag Entertainment
 * @path idParams
 * @header openWeddingHeader
 * @response 200:deleted:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such entertainment service.
 */
export const DELETE = routes.DELETE;
