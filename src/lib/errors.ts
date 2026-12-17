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
