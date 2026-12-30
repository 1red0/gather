import { itemRoutes } from "@/features/records/server/resource-routes";
import { photoVideosResource } from "@/features/records/server/resources";

const routes = itemRoutes(photoVideosResource);

/**
 * Get a photo or video service
 *
 * @operationId getPhotoVideo
 * @tag Photo and video
 * @path idParams
 * @header openWeddingHeader
 * @response 200:photoVideo:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such photo or video service.
 */
export const GET = routes.GET;

/**
 * Change a photo or video service
 *
 * Fields left out stay as they are. `payments` is the whole list: left out, the payments stay as they are; keep a
 * payment's `id` to change it. The server adds BNR's exchange rate of each day. New payments need
 * the item to have a price above 0.
 *
 * @operationId updatePhotoVideo
 * @tag Photo and video
 * @path idParams
 * @header openWeddingHeader
 * @body photoVideoUpdateSchema required
 * @response 200:photoVideo:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such photo or video service.
 * @add 409:errorAnswer:The payments were changed elsewhere meanwhile.
 */
export const PATCH = routes.PATCH;

/**
 * Delete a photo or video service
 *
 * @operationId deletePhotoVideo
 * @tag Photo and video
 * @path idParams
 * @header openWeddingHeader
 * @response 200:deleted:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such photo or video service.
 */
export const DELETE = routes.DELETE;
