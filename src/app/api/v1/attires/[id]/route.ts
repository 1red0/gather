import { itemRoutes } from "@/features/records/server/resource-routes";
import { attiresResource } from "@/features/records/server/resources";

const routes = itemRoutes(attiresResource);

/**
 * Get an attire item
 *
 * @operationId getAttire
 * @tag Attire
 * @path idParams
 * @header openWeddingHeader
 * @response 200:attire:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such attire item.
 */
export const GET = routes.GET;

/**
 * Change an attire item
 *
 * Fields left out stay as they are. `payments` is the whole list: left out, the payments stay as they are; keep a
 * payment's `id` to change it. The server adds BNR's exchange rate of each day. New payments need
 * the item to have a price above 0.
 *
 * @operationId updateAttire
 * @tag Attire
 * @path idParams
 * @header openWeddingHeader
 * @body attireUpdateSchema required
 * @response 200:attire:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such attire item.
 * @add 409:errorAnswer:The payments were changed elsewhere meanwhile.
 */
export const PATCH = routes.PATCH;

/**
 * Delete an attire item
 *
 * @operationId deleteAttire
 * @tag Attire
 * @path idParams
 * @header openWeddingHeader
 * @response 200:deleted:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such attire item.
 */
export const DELETE = routes.DELETE;
