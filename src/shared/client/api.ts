import { HttpError } from "@/shared/errors";
import { failedWith } from "./error-text";
import { leaveFor } from "./leave";
import type { RecordsByKey } from "@/shared/domain/records";
import type { Refusal } from "@/shared/domain/refusals";
import { WEDDING_HEADER } from "@/shared/domain/weddings";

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

/**
 * Fetches JSON from the API; throws an Error with the server's message on
 * failure. A 401 (session expired or signed out elsewhere) goes to the login
 * page unless `redirectOn401` is false.
 */
export async function api<T = unknown>(
  path: string,
  init?: { method?: string; body?: unknown; redirectOn401?: boolean },
): Promise<T> {
  if (standIn) return (await standIn(path, init?.method ?? "GET", init?.body)) as T;
  const sent = init?.body === undefined ? {} : { body: JSON.stringify(init.body) };
  const headers = {
    ...("body" in sent && { "Content-Type": "application/json" }),
    ...(shownWedding !== null && { [WEDDING_HEADER]: String(shownWedding) }),
  };
  const response = await fetch(path, {
    method: init?.method ?? "GET",
    ...(Object.keys(headers).length > 0 && { headers }),
    ...sent,
    cache: "no-store",
  });
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // Non-JSON responses (e.g. a proxy error page) fall through to the status check.
  }
  if (response.status === 401 && init?.redirectOn401 !== false) redirectToLogin();
  if (response.ok) return data as T;
  const refused = refusedAnswer(response.status, data);
  // Like the login page: nothing works until they choose a password.
  if (failedWith(refused, "chooseOwnPassword")) void leaveFor("/new-password");
  throw refused;
}

/** All records of a list. */
export function listAll<Key extends keyof RecordsByKey>(key: Key): Promise<Array<RecordsByKey[Key]>> {
  return api<Array<RecordsByKey[Key]>>(`/api/v1/${key}?offset=0&limit=1000`);
}
