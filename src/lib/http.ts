import { unstable_rethrow } from "next/navigation";
import { z } from "zod";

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

export const notFound = (what: string) => new HttpError(404, `${what} not found`);

export type RouteParams<K extends string> = { params: Promise<Record<K, string>> };

function formatZodError(error: z.ZodError): string {
  return error.issues
    .map((issue) => (issue.path.length ? `${issue.path.join(".")}: ${issue.message}` : issue.message))
    .join("; ");
}

/** Unique-index violations become 409 Conflict on both SQLite and Postgres. */
function isUniqueViolation(error: unknown): boolean {
  const code = (error as { code?: unknown })?.code;
  return code === "23505" || code === "SQLITE_CONSTRAINT_UNIQUE";
}

function isForeignKeyViolation(error: unknown): boolean {
  const code = (error as { code?: unknown })?.code;
  return code === "23503" || code === "SQLITE_CONSTRAINT_FOREIGNKEY";
}

export function errorResponse(error: unknown): Response {
  if (error instanceof HttpError) {
    return Response.json({ detail: error.detail }, { status: error.status });
  }
  if (error instanceof z.ZodError) {
    return Response.json({ detail: formatZodError(error) }, { status: 422 });
  }
  if (isUniqueViolation(error)) {
    return Response.json({ detail: "This change conflicts with an existing record" }, { status: 409 });
  }
  if (isForeignKeyViolation(error)) {
    return Response.json({ detail: "A referenced record does not exist" }, { status: 422 });
  }
  console.error(error);
  return Response.json({ detail: "Internal server error" }, { status: 500 });
}

/** Runs a handler and serializes its result (or error) as JSON. */
export async function respond(work: () => Promise<unknown>, status = 200): Promise<Response> {
  try {
    return Response.json(await work(), { status });
  } catch (error) {
    // Let Next.js's own control-flow errors (e.g. "this route is dynamic")
    // through instead of turning them into a 500 response.
    unstable_rethrow(error);
    return errorResponse(error);
  }
}

export async function readJson<T extends z.ZodType>(request: Request, schema: T): Promise<z.output<T>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new HttpError(422, "Request body must be valid JSON");
  }
  return schema.parse(body);
}

export function parseId(value: string, label = "id"): number {
  if (!/^\d+$/.test(value)) throw new HttpError(422, `${label} must be a positive integer`);
  return Number.parseInt(value, 10);
}

export function parseEnum<T extends string>(value: string, allowed: readonly T[], label: string): T {
  if (!allowed.includes(value as T)) {
    throw new HttpError(422, `${label} must be one of: ${allowed.join(", ")}`);
  }
  return value as T;
}

const paginationSchema = z.object({
  offset: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(1000).default(25),
});

/** Bounded `offset`/`limit` query parameters (limit 1-1000, default 25). */
export function parsePagination(request: Request): { offset: number; limit: number } {
  const params = new URL(request.url).searchParams;
  const result = paginationSchema.safeParse({
    offset: params.get("offset") ?? undefined,
    limit: params.get("limit") ?? undefined,
  });
  if (!result.success) throw new HttpError(422, formatZodError(result.error));
  return result.data;
}

/** Drops keys whose value is `undefined`, i.e. fields absent from a PATCH body. */
export function definedFields<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Partial<T>;
}
