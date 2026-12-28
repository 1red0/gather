import { getDb } from "@/lib/db";
import { materialSchema } from "@/lib/domain/schemas";
import { readJson, respond } from "@/lib/http";
import { getMaterial, saveMaterial } from "@/lib/services/event";

/** What pages and cards look made of, the same for everyone in the wedding. */
export function GET() {
  return respond(async () => ({ material: await getMaterial(await getDb()) }));
}

/** Changes it; answers with the history entry to undo it by. */
export function PUT(request: Request) {
  return respond(async () => {
    const { material } = await readJson(request, materialSchema);
    return saveMaterial(await getDb(), material);
  });
}
