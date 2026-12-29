import { collectionRoutes } from "@/features/records/server/resource-routes";
import { attiresResource } from "@/features/records/server/resources";

const routes = collectionRoutes(attiresResource);

/**
 * List attire items
 *
 * @operationId listAttires
 * @tag Attire
 * @query paginationSchema
 * @header openWeddingHeader
 * @response 200:attire[]:Done.
 * @responseSet wedding,invalid
 */
export const GET = routes.GET;

/**
 * Add an attire item
 *
 * `payments` is the whole list: left out, the payments stay as they are; keep a payment's `id` to change it. The
 * server adds BNR's exchange rate of each day. New payments need
 * the item to have a price above 0.
 *
 * @operationId createAttire
 * @tag Attire
 * @header openWeddingHeader
 * @body attireCreateSchema required
 * @response 200:attire:Done.
 * @responseSet wedding,invalid
 * @add 409:errorAnswer:The payments were changed elsewhere meanwhile.
 */
export const POST = routes.POST;
