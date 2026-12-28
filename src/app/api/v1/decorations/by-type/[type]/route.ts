import { byTypeRoute, decorationsResource } from "@/lib/services/simple-resource";

const routes = byTypeRoute(decorationsResource);

/**
 * List decorations of one type
 *
 * @operationId listDecorationsByType
 * @tag Decor
 * @path decorationTypeParams
 * @query paginationSchema
 * @header openWeddingHeader
 * @response 200:decoration[]:Done.
 * @responseSet wedding,invalid
 */
export const GET = routes.GET;
