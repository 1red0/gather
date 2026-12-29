import type { RsvpBody } from "../model/rsvp-answers";
import type { RsvpLink } from "../model/rsvp-link";

/** Reads a guest's link, or answers it with `body`. Guests have no account, so this isn't `api()`. */
export async function linkRequest(token: string, body?: RsvpBody): Promise<RsvpLink> {
  const response = await fetch(`/api/rsvp/${encodeURIComponent(token)}`, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const data = (await response.json().catch(() => null)) as (RsvpLink & { detail?: string }) | null;
  if (!response.ok || !data) throw new Error(data?.detail ?? "");
  return data;
}
