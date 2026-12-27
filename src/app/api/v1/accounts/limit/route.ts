import { getDb } from "@/lib/db";
import { weddingLimitSchema } from "@/lib/domain/schemas";
import { readJson, respond } from "@/lib/http";
import { getUsualLimit, setUsualLimit } from "@/lib/services/wedding-limit";

/** How many weddings an account may own unless it was given a limit of its own; the master account only. */
export function GET() {
  return respond(async () => getUsualLimit(await getDb()), { anyWedding: true });
}

export function PUT(request: Request) {
  return respond(async () => setUsualLimit(await getDb(), (await readJson(request, weddingLimitSchema)).limit), { anyWedding: true });
}
