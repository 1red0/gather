/** Who comes with whom in the demo, and what always holds for a guest. */
import { refuse } from "@/shared/errors";
import { isCoupleType, MAX_CHILDREN, requiresConfirmedRsvp } from "@/shared/domain/enums";

import type { DemoGuest } from "./blank-rows";
import { find, put, type DemoStore, type Ref } from "./store";

export const partnerOf = ({ rows }: DemoStore, guest: DemoGuest) =>
  rows.guests.find((other) => other.id === guest.partner_id || other.partner_id === guest.id);

/** The guest and whoever comes with them, as the rows a change touches. */
export const pair = (store: DemoStore, guest: DemoGuest): Ref[] =>
  [guest, partnerOf(store, guest)].filter((one) => !!one).map((one) => ["guests", one.id]);

/** The couple and the godparents, who always sit at the wedding party table. */
export const partyGuests = ({ rows }: DemoStore) =>
  rows.guests.filter((guest) => requiresConfirmedRsvp(guest.guest_type));

export const partyTable = ({ rows }: DemoStore) =>
  rows.tables.find((table) => table.table_type === "wedding_party")?.id ?? null;

/** The seats these guests take, their children included; who isn't coming takes none. */
export const seatsOf = (guests: DemoGuest[]) =>
  guests.reduce((sum, guest) => sum + (guest.rsvp_status === "no" ? 0 : 1 + guest.children_count), 0);

export function ensureChildrenFit(total: number): void {
  if (total > MAX_CHILDREN) throw refuse(422, "tooManyChildren", { total, most: MAX_CHILDREN });
}

const CEREMONY_ANSWERS = [
  ["attends_church", "church_answer"],
  ["attends_city_hall", "city_hall_answer"],
] as const;
const SHARED_BY_A_PAIR = ["guest_type", "guest_side", "rsvp_status", "table_id", "attends_church", "attends_city_hall"];

/** What always holds for a guest, and what their plus-one shares with them. */
export function settle(store: DemoStore, guest: DemoGuest): void {
  guest.children_count = guest.children_menus.length;
  if (requiresConfirmedRsvp(guest.guest_type)) {
    Object.assign(guest, {
      rsvp_status: "yes",
      table_id: partyTable(store),
      attends_church: true,
      attends_city_hall: true,
    });
  }
  for (const [ticked, answer] of CEREMONY_ANSWERS) if (!guest[ticked]) guest[answer] = null;
  const partner = partnerOf(store, guest);
  if (!partner || isCoupleType(guest.guest_type)) return;
  for (const field of SHARED_BY_A_PAIR) partner[field] = guest[field];
}

/** The answer and the table a new pair shares: the answer picked for them, else a yes or a no before "pending". */
function shareFrom(guest: DemoGuest, partner: DemoGuest, kept?: unknown): void {
  const answered = guest.rsvp_status === "pending" ? partner : guest;
  const { rsvp_status, church_answer, city_hall_answer } =
    [guest, partner].find((one) => one.rsvp_status === kept) ?? answered;
  if (guest.rsvp_status !== rsvp_status) Object.assign(guest, { rsvp_status, church_answer, city_hall_answer });
  guest.table_id ??= partner.table_id;
  for (const [ticked] of CEREMONY_ANSWERS) guest[ticked] ||= partner[ticked];
}

/** Links a plus-one, new or already on the list, to a guest. */
export function link(store: DemoStore, guest: DemoGuest, partner: DemoGuest, kept?: unknown): void {
  if (find(store, "guests", partner.id)) shareFrom(guest, partner, kept);
  else put(store, ["guests", partner.id], partner);
  if (partner.guest_type === "godparent") guest.guest_type = "godparent";
  if (partner.gift_amount != null)
    Object.assign(guest, { gift_amount: (guest.gift_amount ?? 0) + partner.gift_amount });
  Object.assign(partner, { gift_amount: null, plus_one: false, partner_id: null });
  Object.assign(guest, { plus_one: true, partner_id: partner.id });
  settle(store, guest);
}
