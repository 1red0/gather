import { byTypeRoute, photoVideosResource } from "@/features/records/server/simple-resource";

const routes = byTypeRoute(photoVideosResource);

/**
 * List photo and video services of one type
 *
 * @operationId listPhotoVideosByType
 * @tag Photo and video
 * @path photoVideoTypeParams
 * @query paginationSchema
 * @header openWeddingHeader
 * @response 200:photoVideo[]:Done.
 * @responseSet wedding,invalid
 */
export const GET = routes.GET;
