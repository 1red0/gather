import { byTypeRoute, entertainmentsResource } from "@/features/records/server/simple-resource";

const routes = byTypeRoute(entertainmentsResource);

/**
 * List entertainment services of one type
 *
 * @operationId listEntertainmentsByType
 * @tag Entertainment
 * @path entertainmentTypeParams
 * @query paginationSchema
 * @header openWeddingHeader
 * @response 200:entertainment[]:Done.
 * @responseSet wedding,invalid
 */
export const GET = routes.GET;
