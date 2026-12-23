import { getDb } from "@/lib/db";
import { paletteSchema } from "@/lib/domain/schemas";
import { readJson, respond } from "@/lib/http";
import { getPalette, savePalette } from "@/lib/services/event";

/** The wedding's colours, the same for everyone who opens the app or an RSVP link. */
export function GET() {
  return respond(async () => ({ palette: await getPalette(await getDb()) }));
}

/** Changes them; answers with the history entry to undo it by. */
export function PUT(request: Request) {
  return respond(async () => {
    const { palette } = await readJson(request, paletteSchema);
    return savePalette(await getDb(), palette);
  });
}
