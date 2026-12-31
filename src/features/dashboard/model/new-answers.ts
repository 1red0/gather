import { answerFor } from "@/features/seating/model/seating";
import type { Guest } from "@/shared/domain/records";

/** How many days, today included, an answer counts as new. */
export const NEW_FOR_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

/** What somebody answered; "ceremony" when they come only there. */
export type Said = "yes" | "ceremony" | "no";

/** An answer sent through an RSVP link, for everyone on it. */
export interface NewAnswer {
  /** When it was sent (epoch ms): the same for everyone on the link. */
  at: number;
  guests: Array<{ guest: Guest; said: Said }>;
  message: string | null;
}

function saidBy(guest: Guest): Said {
  if (guest.rsvp_status === "yes") return "yes";
  return (["church", "city_hall"] as const).some((place) => answerFor(guest, place) === "yes") ? "ceremony" : "no";
}

/** The answers guests sent on their links in the last days, newest first; not the ones the couple noted. */
export function newAnswers(guests: Guest[], today: string): NewAnswer[] {
  const since = new Date(`${today}T00:00`).getTime() - (NEW_FOR_DAYS - 1) * DAY_MS;
  const answers = new Map<number, NewAnswer>();
  for (const guest of guests) {
    const at = guest.rsvp_responded_at;
    if (!guest.rsvp_by_link || at === null || at < since) continue;
    const answer = answers.get(at) ?? { at, guests: [], message: null };
    answer.guests.push({ guest, said: saidBy(guest) });
    answer.message ??= guest.rsvp_message;
    answers.set(at, answer);
  }
  return [...answers.values()].sort((one, other) => other.at - one.at);
}
