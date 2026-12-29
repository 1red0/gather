import { collectionRoutes } from "@/features/records/server/resource-routes";
import { decorationsResource } from "@/features/records/server/resources";

const routes = collectionRoutes(decorationsResource);

/**
 * List decorations
 *
 * @operationId listDecorations
 * @tag Decor
 * @query paginationSchema
 * @header openWeddingHeader
 * @response 200:decoration[]:Done.
 * @responseSet wedding,invalid
 */
export const GET = routes.GET;

/**
 * Add a decoration
 *
 * `payments` is the whole list: left out, the payments stay as they are; keep a payment's `id` to change it. The
 * server adds BNR's exchange rate of each day. New payments need
 * the item to have a price above 0.
 *
 * @operationId createDecoration
 * @tag Decor
 * @header openWeddingHeader
 * @body decorationCreateSchema required
 * @response 200:decoration:Done.
 * @responseSet wedding,invalid
 * @add 409:errorAnswer:The payments were changed elsewhere meanwhile.
 */
export const POST = routes.POST;
