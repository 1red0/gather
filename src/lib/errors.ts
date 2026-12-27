/**
 * An error with an HTTP status. Responses use FastAPI's `{ "detail": … }`
 * shape so API clients written for the Python version keep working.
 */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly detail: string,
  ) {
    super(detail);
  }
}

/** Whether the database refused a duplicate of something unique, on both SQLite and Postgres. */
export function isUniqueViolation(error: unknown): boolean {
  const code = (error as { code?: unknown })?.code;
  return code === "23505" || code === "SQLITE_CONSTRAINT_UNIQUE";
}
