import { refusedAnswer } from "@/shared/client/api";
import { reach } from "@/shared/client/connection";
import type { RsvpBody } from "../model/rsvp-answers";
import type { RsvpLink } from "../model/rsvp-link";

/** Reads a guest's link, or answers it with `body`. Guests have no account, so this isn't `api()`. */
export async function linkRequest(token: string, body?: RsvpBody): Promise<RsvpLink> {
  const response = await reach(`/api/rsvp/${encodeURIComponent(token)}`, {
    method: body ? "POST" : "GET",
    ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    cache: "no-store",
  });
  const data = (await response.json().catch(() => null)) as RsvpLink | null;
  if (!response.ok || !data) throw refusedAnswer(response.status, data);
  return data;
}
