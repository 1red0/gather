import { getDb } from "@/server/db";
import { materialSchema } from "@/shared/domain/schemas/appearance";
import { readJson, respond } from "@/server/http";
import { getMaterial, saveMaterial } from "@/features/event/server/appearance";

/**
 * Get what pages and cards look made of
 *
 * @operationId getMaterial
 * @tag Appearance
 * @header openWeddingHeader
 * @response 200:chosenMaterial:Done.
 * @responseSet wedding
 */
export function GET() {
  return respond(async () => ({ material: await getMaterial(await getDb()) }));
}

/**
 * Change what pages and cards look made of
 *
 * @operationId setMaterial
 * @tag Appearance
 * @header openWeddingHeader
 * @body materialSchema required
 * @response 200:savedMaterial:Done.
 * @responseSet wedding,invalid
 */
export function PUT(request: Request) {
  return respond(async () => {
    const { material } = await readJson(request, materialSchema);
    return saveMaterial(await getDb(), material);
  });
}
