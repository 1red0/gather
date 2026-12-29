/**
 * An error with an HTTP status. Responses use FastAPI's `{ "detail": … }`
 * shape so API clients written for the Python version keep working.
 */
export class HttpError extends Error {
  readonly isHttpError = true;

  /** One thrown by the database's rules can come from another copy of this class: see shared.ts. */
  static override [Symbol.hasInstance](value: unknown): boolean {
    return (value as { isHttpError?: unknown } | null | undefined)?.isHttpError === true;
  }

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
