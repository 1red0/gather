import { HttpError } from "@/shared/errors";
import { failedWith } from "./error-text";
import { leaveFor } from "./leave";
import type { RecordsByKey } from "@/shared/domain/records";
import type { Refusal } from "@/shared/domain/refusals";
import { SAVE_HEADER, WEDDING_HEADER } from "@/shared/domain/weddings";

/** A record of any list, for what works on all of them: each field has to be checked before it is used. */
export type ApiRecord = Record<string, unknown> & { id: number };

/** The error for an answer that refuses the request: the server's sentence, and its codes for the screens. */
export function refusedAnswer(status: number, data: unknown): HttpError {
  const { detail, refusals } = (data ?? {}) as { detail?: string; refusals?: Refusal[] };
  return new HttpError(status, detail ?? "", refusals);
}

/** Sends the browser to the login page, returning here afterwards. */
export function redirectToLogin(): void {
  const here = `${window.location.pathname}${window.location.search}`;
  void leaveFor(`/login?next=${encodeURIComponent(here)}`);
}

let shownWedding: number | null = null;

/** Says which wedding this page shows: the server then refuses it any other (see WEDDING_HEADER). Kept until the page loads again. */
export function showsWedding(id: number): void {
  shownWedding ??= id;
}

/** Answers instead of the server: the demo (demo.ts). */
export type ApiStandIn = (path: string, method: string, body: unknown) => Promise<unknown>;

let standIn: ApiStandIn | null = null;

/** Has `answer` answer every request from now on, until the returned function is called. */
export function answerWith(answer: ApiStandIn): () => void {
  standIn = answer;
  return () => {
    if (standIn === answer) standIn = null;
  };
}

interface ApiInit {
  method?: string;
  body?: unknown;
  redirectOn401?: boolean;
  /** Names the form that adds a record: see SAVE_HEADER. */
  saveId?: string;
  /** Finishes even when the page is left meanwhile; for bodies under 64 KB. */
  keepalive?: boolean;
}

/** What goes along with a request: the body as JSON, and which wedding the page shows. */
function requestOf({ method = "GET", body, saveId, keepalive = false }: ApiInit): RequestInit {
  const headers = {
    ...(body !== undefined && { "Content-Type": "application/json" }),
    ...(saveId !== undefined && { [SAVE_HEADER]: saveId }),
    ...(shownWedding !== null && { [WEDDING_HEADER]: String(shownWedding) }),
  };
  return {
    method,
    ...(Object.keys(headers).length > 0 && { headers }),
    ...(body !== undefined && { body: JSON.stringify(body) }),
    cache: "no-store",
    ...(keepalive && { keepalive }),
  };
}

/** The answer's JSON; null for any other (e.g. a proxy's error page). */
async function jsonOf(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/**
 * What the API answers, for this page's wedding; throws an Error with the
 * server's message on failure. A 401 (session expired or signed out elsewhere)
 * goes to the login page unless `redirectOn401` is false.
 */
export async function apiResponse(path: string, init: ApiInit = {}): Promise<Response> {
  const response = await fetch(path, requestOf(init));
  if (response.status === 401 && init.redirectOn401 !== false) redirectToLogin();
  if (response.ok) return response;
  const refused = refusedAnswer(response.status, await jsonOf(response));
  // Like the login page: nothing works until they choose a password.
  if (failedWith(refused, "chooseOwnPassword")) void leaveFor("/new-password");
  throw refused;
}

/** Fetches JSON from the API; fails like apiResponse(). */
export async function api<T = unknown>(path: string, init: ApiInit = {}): Promise<T> {
  if (standIn) return (await standIn(path, init.method ?? "GET", init.body)) as T;
  return (await jsonOf(await apiResponse(path, init))) as T;
}

/** All records of a list. */
export function listAll<Key extends keyof RecordsByKey>(key: Key): Promise<Array<RecordsByKey[Key]>> {
  return api<Array<RecordsByKey[Key]>>(`/api/v1/${key}?offset=0&limit=1000`);
}
