import { sql } from "kysely";

import { getDb } from "@/lib/db";
import { resolveDatabaseConfig } from "@/lib/db/config";
import { respond } from "@/lib/http";

/** Public liveness check: reports the database type and whether it answers. */
export function GET(request: Request) {
  void request.url; // read the request so the handler is never prerendered
  return respond(
    async () => {
      const db = await getDb();
      await sql`select 1`.execute(db);
      return { ok: true, database: resolveDatabaseConfig().dialect };
    },
    { public: true },
  );
}
