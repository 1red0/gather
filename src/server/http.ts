import { headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";

import { runAs, type Actor } from "./actor";
import { hidesMoney, refuseMoney, withoutMoney } from "./budget-access";
import { HttpError, isUniqueViolation, refuse } from "@/shared/errors";
import { refuseSavedBefore } from "./audit/saved-before";
import { actorFor, askedWedding, requireUser } from "./auth/session";
import { getDb } from "./db";
import { paginationSchema } from "@/shared/domain/schemas/fields";
import { SAVE_HEADER } from "@/shared/domain/weddings";
import { reportError, watched } from "./monitoring";
import { refusedFields } from "./refused-fields";

export { HttpError };

export interface RouteParams<K extends string> {
  params: Promise<Record<K, string>>;
}

function formatZodError(error: z.ZodError): string {
  return error.issues
    .map((issue) => (issue.path.length ? `${issue.path.join(".")}: ${issue.message}` : issue.message))
    .join("; ");
}

function isForeignKeyViolation(error: unknown): boolean {
  const code = (error as { code?: unknown } | null | undefined)?.code;
  return code === "23503" || code === "SQLITE_CONSTRAINT_FOREIGNKEY";
}

const refusedInput = (error: z.ZodError) => new HttpError(422, formatZodError(error), refusedFields(error));

const refusal = ({ status, detail, refusals }: HttpError): Response =>
  Response.json({ detail, ...(refusals.length > 0 && { refusals }) }, { status });

export function errorResponse(error: unknown): Response {
  if (error instanceof HttpError) return refusal(error);
  if (error instanceof z.ZodError) return refusal(refusedInput(error));
  if (isUniqueViolation(error)) return refusal(refuse(409, "conflict"));
  if (isForeignKeyViolation(error)) return refusal(refuse(422, "goneReference"));
  reportError("Request failed", error);
  return refusal(refuse(500, "serverError"));
}

/** Sends the browser on to another page; a path stays on whatever address the browser used. */
export const redirectTo = (location: string): Response =>
  new Response(null, { status: 303, headers: { Location: location, "Cache-Control": "no-store" } });

interface RespondOptions {
  /** Works signed out. */
  public?: boolean;
  /** Who a public route acts for. */
  actor?: Actor;
  /**
   * Is about the signed-in person, not the wedding they have open: it works
   * with none, and for a view-only member too. Planning data is out of reach.
   */
  anyWedding?: boolean;
  /** The wedding named in the address, for what the browser opens by itself and so without WEDDING_HEADER. */
  wedding?: string | null;
  /** Not in the monitoring: the monitoring's own reports. */
  unwatched?: boolean;
}

/** The signed-in user, as the actor of what the route does. */
async function signedInActor({ anyWedding = false, wedding = null }: RespondOptions): Promise<Actor> {
  const asked = await askedWedding(wedding);
  const user = await requireUser(asked);
  if (user.must_change_password) throw refuse(403, "chooseOwnPassword");
  if (anyWedding) return { userId: user.id, name: user.username, ...(user.master && { master: true }) };
  if (asked !== null && asked !== user.event?.id) throw refuse(403, "noLongerMember");
  const actor = actorFor(user);
  const saveId = (await headers()).get(SAVE_HEADER);
  return saveId === null ? actor : { ...actor, saveId: checkedSaveId(saveId) };
}

function checkedSaveId(saveId: string): string {
  if (!/^[\w-]{16,64}$/.test(saveId))
    throw new HttpError(422, `${SAVE_HEADER} must be 16-64 letters, digits or dashes`);
  return saveId;
}

/** Does the work, unless the same form did it already. */
async function workOnce(actor: Actor, work: () => Promise<Response>): Promise<Response> {
  if (actor.saveId) await refuseSavedBefore(await getDb(), actor.saveId);
  return work();
}

/**
 * Runs a handler and serializes its result (or error) as JSON. Every API
 * route requires a signed-in user unless it passes `{ public: true }`. Whoever
 * may not see the budget gets it without its amounts.
 */
export async function respond(work: () => Promise<unknown>, options: RespondOptions = {}): Promise<Response> {
  return respondWith(async () => {
    const answer = await work();
    return Response.json(hidesMoney() ? withoutMoney(answer) : answer);
  }, options);
}

/**
 * Like respond(), for handlers that build their own Response (e.g. a file
 * download). Changes made by `work` are recorded under the signed-in user,
 * or under `options.actor` for public routes.
 */
export function respondWith(work: () => Promise<Response>, options: RespondOptions = {}): Promise<Response> {
  const answer = () => answerWith(work, options);
  return options.unwatched ? answer() : watched(answer);
}

async function answerWith(work: () => Promise<Response>, options: RespondOptions): Promise<Response> {
  const started = performance.now();
  let response: Response;
  try {
    let actor: Actor = options.actor ?? { userId: null, name: "system" };
    if (!options.public) actor = await signedInActor(options);
    response = await runAs(actor, () => workOnce(actor, work));
  } catch (error) {
    // Let Next.js's own control-flow errors (e.g. "this route is dynamic")
    // through instead of turning them into a 500 response.
    unstable_rethrow(error);
    response = errorResponse(error);
  }
  return withServerTiming(response, performance.now() - started);
}

/**
 * Adds how long the server spent on the request (session check, database,
 * work) as a Server-Timing header, shown in the browser's Network tab under
 * Timing. Anything above it there is network or cold-start time.
 */
function withServerTiming(response: Response, ms: number): Response {
  try {
    response.headers.append("Server-Timing", `app;desc="Server";dur=${ms.toFixed(1)}`);
  } catch {
    // Some responses have immutable headers; the timing is only a hint.
  }
  return response;
}

export async function readJson<T extends z.ZodType>(request: Request, schema: T): Promise<z.output<T>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw refuse(422, "notJson");
  }
  refuseMoney(body);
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

/** The query parameters a schema asks for; an empty one counts as left out. */
export function parseQuery<T>(request: Request, schema: z.ZodType<T>): T {
  const given = [...new URL(request.url).searchParams].filter(([, value]) => value !== "");
  const result = schema.safeParse(Object.fromEntries(given));
  if (!result.success) throw refusedInput(result.error);
  return result.data;
}

/** Bounded `offset`/`limit` query parameters (limit 1-1000, default 25). */
export function parsePagination(request: Request): { offset: number; limit: number } {
  const params = new URL(request.url).searchParams;
  const result = paginationSchema.safeParse({
    offset: params.get("offset") ?? undefined,
    limit: params.get("limit") ?? undefined,
  });
  if (!result.success) throw refusedInput(result.error);
  return result.data;
}

/** Drops keys whose value is `undefined`, i.e. fields absent from a PATCH body. */
export function definedFields<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Partial<T>;
}
