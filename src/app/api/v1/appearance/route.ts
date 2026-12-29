import { getDb } from "@/server/db";
import { respond } from "@/server/http";
import { getAppearance } from "@/features/event/server/appearance";

/**
 * Get everything that makes the app look like the wedding's
 *
 * Its colours, decorations, lettering and material in one answer. Each has an address of its own to change it.
 *
 * @operationId getAppearance
 * @tag Appearance
 * @header openWeddingHeader
 * @response 200:chosenAppearance:Done.
 * @responseSet wedding
 */
export function GET() {
  return respond(async () => getAppearance(await getDb()));
}
