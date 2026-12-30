import { itemRoutes } from "@/features/records/server/resource-routes";
import { venuesResource } from "@/features/records/server/resources";

const routes = itemRoutes(venuesResource);

/**
 * Get a venue
 *
 * @operationId getVenue
 * @tag Venues
 * @path idParams
 * @header openWeddingHeader
 * @response 200:venue:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such venue.
 */
export const GET = routes.GET;

/**
 * Change a venue
 *
 * Fields left out stay as they are. `payments` is the whole list: left out, the payments stay as they are; keep a
 * payment's `id` to change it. The server adds BNR's exchange rate of each day. New payments need
 * the item to have a price above 0.
 *
 * @operationId updateVenue
 * @tag Venues
 * @path idParams
 * @header openWeddingHeader
 * @body venueUpdateSchema required
 * @response 200:venue:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such venue.
 * @add 409:errorAnswer:The payments were changed elsewhere meanwhile; or the event uses this venue and its type has to stay.
 */
export const PATCH = routes.PATCH;

/**
 * Delete a venue
 *
 * @operationId deleteVenue
 * @tag Venues
 * @path idParams
 * @header openWeddingHeader
 * @response 200:deleted:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such venue.
 */
export const DELETE = routes.DELETE;
