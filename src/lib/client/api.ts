import type { RecordsByKey } from "@/lib/domain/records";
import { CHOOSE_PASSWORD_MESSAGE } from "@/lib/domain/members";
import { WEDDING_HEADER } from "@/lib/domain/weddings";

/** A record of any list, for what works on all of them: each field has to be checked before it is used. */
export type ApiRecord = Record<string, unknown> & { id: number };

function readError(data: unknown): string {
  const detail = (data as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail))
    return detail
      .map((item) => item?.msg)
      .filter(Boolean)
      .join("; ");
  return "The request could not be completed.";
}

/** Sends the browser to the login page, returning here afterwards. */
export function redirectToLogin(): void {
  const here = `${window.location.pathname}${window.location.search}`;
  // A full page load on purpose: it drops all client state of the old session.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`/login?next=${encodeURIComponent(here)}`);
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
  const headers = {
    ...(init?.body !== undefined && { "Content-Type": "application/json" }),
    ...(shownWedding !== null && { [WEDDING_HEADER]: String(shownWedding) }),
  };
  const response = await fetch(path, {
    method: init?.method ?? "GET",
    headers: Object.keys(headers).length ? headers : undefined,
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // Non-JSON responses (e.g. a proxy error page) fall through to the status check.
  }
  if (response.status === 401 && init?.redirectOn401 !== false) redirectToLogin();
  // A full page load, like the login page: nothing works until they choose a password.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  if (response.status === 403 && readError(data) === CHOOSE_PASSWORD_MESSAGE) window.location.assign("/new-password");
  if (!response.ok) throw new Error(readError(data));
  return data as T;
}

/** All records of a list. */
export function listAll<Key extends keyof RecordsByKey>(key: Key): Promise<Array<RecordsByKey[Key]>> {
  return api<Array<RecordsByKey[Key]>>(`/api/v1/${key}?offset=0&limit=1000`);
}
