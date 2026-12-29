import { byTypeRoute, attiresResource } from "@/features/records/server/simple-resource";

const routes = byTypeRoute(attiresResource);

/**
 * List attire items of one type
 *
 * @operationId listAttiresByType
 * @tag Attire
 * @path attireTypeParams
 * @query paginationSchema
 * @header openWeddingHeader
 * @response 200:attire[]:Done.
 * @responseSet wedding,invalid
 */
export const GET = routes.GET;
