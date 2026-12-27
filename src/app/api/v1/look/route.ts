import { getDb } from "@/lib/db";
import { lookSchema } from "@/lib/domain/schemas";
import { readJson, respond } from "@/lib/http";
import { getLook, saveLook } from "@/lib/services/event";

/** How the app is decorated, the same for everyone in the wedding. */
export function GET() {
  return respond(async () => ({ look: await getLook(await getDb()) }));
}

/** Changes it; answers with the history entry to undo it by. */
export function PUT(request: Request) {
  return respond(async () => {
    const { look } = await readJson(request, lookSchema);
    return saveLook(await getDb(), look);
  });
}
