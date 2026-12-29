import path from "node:path";

export type DialectName = "sqlite" | "postgres";

export interface DatabaseConfig {
  dialect: DialectName;
  /** Postgres connection string, or the SQLite file path. */
  location: string;
}

const DEFAULT_SQLITE_FILE = "data/wedding-planner.db";

/**
 * Picks the database from the environment:
 *
 * - `DATABASE_URL=postgres://…` (or `postgresql://…`) uses PostgreSQL.
 * - `DATABASE_URL=file:./path.db`, or no `DATABASE_URL`, uses a SQLite file.
 *
 * `POSTGRES_URL` is accepted as a fallback because Vercel's Postgres
 * integrations (Neon, Supabase…) set it.
 */
export function resolveDatabaseConfig(env: NodeJS.ProcessEnv = process.env): DatabaseConfig {
  const url = env.DATABASE_URL?.trim() || env.POSTGRES_URL?.trim() || "";

  if (/^postgres(ql)?:\/\//i.test(url)) {
    return { dialect: "postgres", location: url };
  }

  if (env.VERCEL) {
    throw new Error(
      "SQLite cannot be used on Vercel because the filesystem is read-only and not shared between requests. " +
        "Set DATABASE_URL to a PostgreSQL connection string.",
    );
  }

  const file = url ? url.replace(/^(sqlite|file):(\/\/)?/i, "") : DEFAULT_SQLITE_FILE;
  return { dialect: "sqlite", location: path.resolve(/* turbopackIgnore: true */ process.cwd(), file) };
}

export function describeDatabase(config: DatabaseConfig): string {
  if (config.dialect === "sqlite") return `SQLite (${config.location})`;
  try {
    const url = new URL(config.location);
    return `PostgreSQL (${url.hostname}${url.pathname})`;
  } catch {
    return "PostgreSQL";
  }
}
