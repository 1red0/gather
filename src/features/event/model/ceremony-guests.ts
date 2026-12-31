import { findPartner, isCouple, isSpecialGuest, partnerLabel } from "@/features/guests/model/pairs";
import { answerFor, countPeople, describePeople } from "@/features/seating/model/seating";
import { type Ceremony, CEREMONY_ANSWER_COLUMN, CEREMONY_COLUMN } from "@/shared/domain/enums";
import type { Guest, ShownGuest } from "@/shared/domain/records";

/** What a guest answered for a ceremony; null while they are not ticked for it, or haven't answered. */
export const answerOf = (guest: Guest, ceremony: Ceremony) =>
  guest[CEREMONY_COLUMN[ceremony]] ? guest[CEREMONY_ANSWER_COLUMN[ceremony]] : null;

export const attending = (guests: Guest[], ceremony: Ceremony): Set<number> =>
  new Set(guests.filter((guest) => guest[CEREMONY_COLUMN[ceremony]]).map((guest) => guest.id));

/** The couple and godparents are always at both ceremonies. */
export const isTicked = (guest: Guest, picked: ReadonlySet<number>): boolean =>
  picked.has(guest.id) || isSpecialGuest(guest.guest_type);

/** The couple first, then godparents, then everyone else by name. */
function rank({ guest_type }: Guest): number {
  if (isCouple(guest_type)) return 0;
  return guest_type === "godparent" ? 1 : 2;
}

export const inListOrder = (guests: Guest[]): ShownGuest[] =>
  guests
    .map((guest): ShownGuest => ({ ...guest, partner_label: partnerLabel(guest, guests) }))
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));

/** The ticked guests after a tap on one: a guest and their plus-one are ticked and unticked together. */
export function toggleWithPartner(picked: ReadonlySet<number>, guest: Guest, guests: Guest[]): Set<number> {
  const partner = findPartner(guest, guests);
  const pair = partner ? [guest.id, partner.id] : [guest.id];
  return picked.has(guest.id) ? new Set([...picked].filter((id) => !pair.includes(id))) : new Set([...picked, ...pair]);
}

/** How many come and how many don't, children included: the same numbers as the dashboard's "Who comes where". */
export function countAnswers(guests: Guest[], ceremony: Ceremony): { yes: string; no: number } {
  const answered = (answer: "yes" | "no") =>
    countPeople(guests.filter((guest) => answerFor(guest, ceremony) === answer));
  const coming = answered("yes");
  return {
    yes: coming.children ? `${coming.total} (${describePeople(coming)})` : String(coming.total),
    no: answered("no").total,
  };
}

/** The same text for the same guests, whatever order they were picked in. */
export const idsKey = (ids: Iterable<number>): string => [...ids].sort((a, b) => a - b).join(",");

/**
 * The guest list after a ceremony's list was saved, with the saved guests as
 * the server returned them. Unticked guests lose their answer for it, so no
 * stale "Confirmed" stays behind.
 */
export function withCeremonySaved(guests: Guest[], ceremony: Ceremony, saved: Guest[]): Guest[] {
  const kept = new Map(saved.map((guest) => [guest.id, guest]));
  const left = { [CEREMONY_COLUMN[ceremony]]: false, [CEREMONY_ANSWER_COLUMN[ceremony]]: null };
  return guests.map((guest) => kept.get(guest.id) ?? { ...guest, ...left });
}

/** Part of the guests, as the checklist can be narrowed to: "guest_side:bride", or "" for all. */
export const isInGroup = (guest: Guest, group: string): boolean => {
  const [field, value] = group.split(":");
  return !value || (field === "guest_side" ? guest.guest_side : guest.guest_type) === value;
};

/** The ticked guests after ticking or unticking all of these, with whoever comes along with them. */
export function withAll(picked: ReadonlySet<number>, some: Guest[], ticked: boolean, guests: Guest[]): Set<number> {
  const pairs = new Set(some.flatMap((guest) => [guest.id, findPartner(guest, guests)?.id ?? guest.id]));
  return ticked ? new Set([...picked, ...pairs]) : new Set([...picked].filter((id) => !pairs.has(id)));
}
