import { collectionRoutes } from "@/features/records/server/resource-routes";
import { entertainmentsResource } from "@/features/records/server/resources";

const routes = collectionRoutes(entertainmentsResource);

/**
 * List entertainment services
 *
 * @operationId listEntertainments
 * @tag Entertainment
 * @query paginationSchema
 * @header openWeddingHeader
 * @response 200:entertainment[]:Done.
 * @responseSet wedding,invalid
 */
export const GET = routes.GET;

/**
 * Add an entertainment service
 *
 * `payments` is the whole list: left out, the payments stay as they are; keep a payment's `id` to change it. The
 * server adds BNR's exchange rate of each day. New payments need
 * the item to have a price above 0.
 *
 * @operationId createEntertainment
 * @tag Entertainment
 * @header openWeddingHeader
 * @body entertainmentCreateSchema required
 * @response 200:entertainment:Done.
 * @responseSet wedding,invalid
 * @add 409:errorAnswer:The payments were changed elsewhere meanwhile.
 */
export const POST = routes.POST;
