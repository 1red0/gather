import { collectionRoutes } from "@/features/records/server/resource-routes";
import { dayMomentsResource } from "@/features/records/server/resources";

const routes = collectionRoutes(dayMomentsResource);

/**
 * List the moments of the wedding day
 *
 * The ceremonies and the party are not among them: `GET /event` has those.
 *
 * @operationId listDayMoments
 * @tag Day plan
 * @query paginationSchema
 * @header openWeddingHeader
 * @response 200:dayMoment[]:Done.
 * @responseSet wedding,invalid
 */
export const GET = routes.GET;

/**
 * Add a moment of the wedding day
 *
 * @operationId createDayMoment
 * @tag Day plan
 * @header newRecordHeaders
 * @body dayMomentCreateSchema required
 * @response 200:dayMoment:Done.
 * @responseSet wedding,invalid
 */
export const POST = routes.POST;
