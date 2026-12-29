import { collectionRoutes } from "@/features/records/server/resource-routes";
import { photoVideosResource } from "@/features/records/server/resources";

const routes = collectionRoutes(photoVideosResource);

/**
 * List photo and video services
 *
 * @operationId listPhotoVideos
 * @tag Photo and video
 * @query paginationSchema
 * @header openWeddingHeader
 * @response 200:photoVideo[]:Done.
 * @responseSet wedding,invalid
 */
export const GET = routes.GET;

/**
 * Add a photo or video service
 *
 * `payments` is the whole list: left out, the payments stay as they are; keep a payment's `id` to change it. The
 * server adds BNR's exchange rate of each day. New payments need
 * the item to have a price above 0.
 *
 * @operationId createPhotoVideo
 * @tag Photo and video
 * @header openWeddingHeader
 * @body photoVideoCreateSchema required
 * @response 200:photoVideo:Done.
 * @responseSet wedding,invalid
 * @add 409:errorAnswer:The payments were changed elsewhere meanwhile.
 */
export const POST = routes.POST;
