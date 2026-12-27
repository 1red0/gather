import { getDb } from "@/lib/db";
import { storageTotalSchema } from "@/lib/domain/schemas";
import { readJson, respond } from "@/lib/http";
import { getStorageOverview, setStorageTotal } from "@/lib/services/storage";

/** The space of the whole app and each wedding's part, for the master account only. */
export function GET() {
  return respond(async () => getStorageOverview(await getDb()), { anyWedding: true });
}

/** Changes how much all the weddings may keep together. */
export function PUT(request: Request) {
  return respond(async () => setStorageTotal(await getDb(), (await readJson(request, storageTotalSchema)).total_mb), { anyWedding: true });
}
