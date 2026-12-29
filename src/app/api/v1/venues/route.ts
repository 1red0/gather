import { collectionRoutes } from "@/features/records/server/resource-routes";
import { venuesResource } from "@/features/records/server/resources";

const routes = collectionRoutes(venuesResource);

/**
 * List venues
 *
 * @operationId listVenues
 * @tag Venues
 * @query paginationSchema
 * @header openWeddingHeader
 * @response 200:venue[]:Done.
 * @responseSet wedding,invalid
 */
export const GET = routes.GET;

/**
 * Add a venue
 *
 * `payments` is the whole list: left out, the payments stay as they are; keep a payment's `id` to change it. The
 * server adds BNR's exchange rate of each day. New payments need
 * the item to have a price above 0.
 *
 * @operationId createVenue
 * @tag Venues
 * @header openWeddingHeader
 * @body venueCreateSchema required
 * @response 200:venue:Done.
 * @responseSet wedding,invalid
 * @add 409:errorAnswer:The payments were changed elsewhere meanwhile; or the event uses this venue and its type has to stay.
 */
export const POST = routes.POST;
