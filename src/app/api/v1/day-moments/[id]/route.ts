import { itemRoutes } from "@/features/records/server/resource-routes";
import { dayMomentsResource } from "@/features/records/server/resources";

const routes = itemRoutes(dayMomentsResource);

/**
 * Get a moment of the wedding day
 *
 * @operationId getDayMoment
 * @tag Day plan
 * @path idParams
 * @header openWeddingHeader
 * @response 200:dayMoment:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such moment.
 */
export const GET = routes.GET;

/**
 * Change a moment of the wedding day
 *
 * Fields left out stay as they are.
 *
 * @operationId updateDayMoment
 * @tag Day plan
 * @path idParams
 * @header openWeddingHeader
 * @body dayMomentUpdateSchema required
 * @response 200:dayMoment:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such moment.
 */
export const PATCH = routes.PATCH;

/**
 * Delete a moment of the wedding day
 *
 * @operationId deleteDayMoment
 * @tag Day plan
 * @path idParams
 * @header openWeddingHeader
 * @response 200:ok:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such moment.
 */
export const DELETE = routes.DELETE;
