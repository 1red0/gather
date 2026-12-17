import fs from "node:fs";

/**
 * Loads .env.local (then .env) like Next.js does, so the db:* scripts use the
 * same database as `pnpm dev`. Variables already set in the shell win.
 */
for (const file of [".env.local", ".env"]) {
  if (fs.existsSync(file)) process.loadEnvFile(file);
}
