import { byTypeRoute } from "@/features/records/server/resource-routes";
import { entertainmentsResource } from "@/features/records/server/resources";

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
