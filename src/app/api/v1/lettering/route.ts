import { getDb } from "@/lib/db";
import { letteringSchema } from "@/lib/domain/schemas";
import { readJson, respond } from "@/lib/http";
import { getLettering, saveLettering } from "@/lib/services/event";

/** What titles are written in, the same for everyone in the wedding. */
export function GET() {
  return respond(async () => ({ lettering: await getLettering(await getDb()) }));
}

/** Changes it; answers with the history entry to undo it by. */
export function PUT(request: Request) {
  return respond(async () => {
    const { lettering } = await readJson(request, letteringSchema);
    return saveLettering(await getDb(), lettering);
  });
}
