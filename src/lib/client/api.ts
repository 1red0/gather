// Records come back from the API as plain JSON objects.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ApiRecord = Record<string, any> & { id: number };

function readError(data: unknown): string {
  const detail = (data as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map((item) => item?.msg).filter(Boolean).join("; ");
  return "The request could not be completed.";
}

/** Fetches JSON from the API; throws an Error with the server's message on failure. */
export async function api<T = unknown>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const response = await fetch(path, {
    method: init?.method ?? "GET",
    headers: init?.body === undefined ? undefined : { "Content-Type": "application/json" },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // Non-JSON responses (e.g. a proxy error page) fall through to the status check.
  }
  if (!response.ok) throw new Error(readError(data));
  return data as T;
}

export function listAll(endpoint: string): Promise<ApiRecord[]> {
  return api<ApiRecord[]>(`${endpoint}?offset=0&limit=1000`);
}
