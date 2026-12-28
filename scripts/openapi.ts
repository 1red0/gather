/**
 * Writes the OpenAPI definition of the API to docs/openapi.json, from the
 * schemas and operations in src/lib/openapi. Run it after changing the API:
 *
 *   pnpm api:definition
 */
import fs from "node:fs";
import path from "node:path";

import { apiDefinition } from "@/lib/openapi/document";

const file = path.join(import.meta.dirname, "../docs/openapi.json");
fs.writeFileSync(file, `${JSON.stringify(apiDefinition(), null, 2)}\n`);
console.log(`Wrote ${path.relative(process.cwd(), file)}`);
