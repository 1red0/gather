import { getDb } from "@/server/db";
import { paletteSchema } from "@/shared/domain/schemas/appearance";
import { readJson, respond } from "@/server/http";
import { getPalette, savePalette } from "@/features/event/server/appearance";

/**
 * Get the wedding's colours
 *
 * @operationId getPalette
 * @tag Appearance
 * @header openWeddingHeader
 * @response 200:chosenPalette:Done.
 * @responseSet wedding
 */
export function GET() {
  return respond(async () => ({ palette: await getPalette(await getDb()) }));
}

/**
 * Change the wedding's colours
 *
 * @operationId setPalette
 * @tag Appearance
 * @header openWeddingHeader
 * @body paletteSchema required
 * @response 200:savedPalette:Done.
 * @responseSet wedding,invalid
 */
export function PUT(request: Request) {
  return respond(async () => {
    const { palette } = await readJson(request, paletteSchema);
    return savePalette(await getDb(), palette);
  });
}
