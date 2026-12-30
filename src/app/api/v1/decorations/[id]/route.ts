import { itemRoutes } from "@/features/records/server/resource-routes";
import { decorationsResource } from "@/features/records/server/resources";

const routes = itemRoutes(decorationsResource);

/**
 * Get a decoration
 *
 * @operationId getDecoration
 * @tag Decor
 * @path idParams
 * @header openWeddingHeader
 * @response 200:decoration:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such decoration.
 */
export const GET = routes.GET;

/**
 * Change a decoration
 *
 * Fields left out stay as they are. `payments` is the whole list: left out, the payments stay as they are; keep a
 * payment's `id` to change it. The server adds BNR's exchange rate of each day. New payments need
 * the item to have a price above 0.
 *
 * @operationId updateDecoration
 * @tag Decor
 * @path idParams
 * @header openWeddingHeader
 * @body decorationUpdateSchema required
 * @response 200:decoration:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such decoration.
 * @add 409:errorAnswer:The payments were changed elsewhere meanwhile.
 */
export const PATCH = routes.PATCH;

/**
 * Delete a decoration
 *
 * @operationId deleteDecoration
 * @tag Decor
 * @path idParams
 * @header openWeddingHeader
 * @response 200:deleted:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such decoration.
 */
export const DELETE = routes.DELETE;
