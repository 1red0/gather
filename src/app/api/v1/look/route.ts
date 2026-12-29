import { getDb } from "@/server/db";
import { lookSchema } from "@/shared/domain/schemas/appearance";
import { readJson, respond } from "@/server/http";
import { getLook, saveLook } from "@/features/event/server/appearance";

/**
 * Get how the app is decorated
 *
 * @operationId getLook
 * @tag Appearance
 * @header openWeddingHeader
 * @response 200:chosenLook:Done.
 * @responseSet wedding
 */
export function GET() {
  return respond(async () => ({ look: await getLook(await getDb()) }));
}

/**
 * Change how the app is decorated
 *
 * @operationId setLook
 * @tag Appearance
 * @header openWeddingHeader
 * @body lookSchema required
 * @response 200:savedLook:Done.
 * @responseSet wedding,invalid
 */
export function PUT(request: Request) {
  return respond(async () => {
    const { look } = await readJson(request, lookSchema);
    return saveLook(await getDb(), look);
  });
}
