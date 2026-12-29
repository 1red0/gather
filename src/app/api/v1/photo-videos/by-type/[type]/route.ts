import { byTypeRoute } from "@/features/records/server/resource-routes";
import { photoVideosResource } from "@/features/records/server/resources";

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
