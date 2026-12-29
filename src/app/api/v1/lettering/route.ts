import { getDb } from "@/server/db";
import { letteringSchema } from "@/shared/domain/schemas/appearance";
import { readJson, respond } from "@/server/http";
import { getLettering, saveLettering } from "@/features/event/server/appearance";

/**
 * Get how much of the app is in calligraphic letters
 *
 * @operationId getLettering
 * @tag Appearance
 * @header openWeddingHeader
 * @response 200:chosenLettering:Done.
 * @responseSet wedding
 */
export function GET() {
  return respond(async () => ({ lettering: await getLettering(await getDb()) }));
}

/**
 * Change how much of the app is in calligraphic letters
 *
 * @operationId setLettering
 * @tag Appearance
 * @header openWeddingHeader
 * @body letteringSchema required
 * @response 200:savedLettering:Done.
 * @responseSet wedding,invalid
 */
export function PUT(request: Request) {
  return respond(async () => {
    const { lettering } = await readJson(request, letteringSchema);
    return saveLettering(await getDb(), lettering);
  });
}
