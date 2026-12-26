import { getDb } from "@/lib/db";
import { weddingCreateSchema } from "@/lib/domain/schemas";
import { readJson, respond } from "@/lib/http";
import { createWedding, listWeddings } from "@/lib/services/weddings";

/** The signed-in person's weddings, open or not. */
export function GET() {
  return respond(async () => listWeddings(await getDb()), { anyWedding: true });
}

/** Makes a wedding and opens it. */
export function POST(request: Request) {
  return respond(async () => createWedding(await getDb(), await readJson(request, weddingCreateSchema)), { anyWedding: true });
}
