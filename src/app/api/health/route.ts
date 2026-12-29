import { sql } from "kysely";
import { headers } from "next/headers";

import { getDb } from "@/lib/db";
import { resolveDatabaseConfig } from "@/lib/db/config";
import { respond } from "@/lib/http";

/**
 * Check that the app and its database answer
 *
 * @operationId getHealth
 * @tag Health
 * @auth none
 * @response 200:health:Done.
 */
export async function GET() {
  await headers(); // read the request so the handler is never prerendered
  return respond(
    async () => {
      const db = await getDb();
      await sql`select 1`.execute(db);
      return { ok: true, database: resolveDatabaseConfig().dialect };
    },
    { public: true },
  );
}
