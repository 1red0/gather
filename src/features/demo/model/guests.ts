/** The demo's guests, with the server's rules (src/features/guests/server). */
import { plainText } from "@/shared/client/format";
import {
  childMenusFor,
  DEFAULT_TABLE_CAPACITY,
  isCoupleType,
  MAX_TABLE_SEATS,
  requiresConfirmedRsvp,
  type GuestType,
} from "@/shared/domain/enums";

import type { DemoGuest } from "./blank-rows";
import { ensureChildrenFit, link, pair, partnerOf, partyGuests, partyTable, seatsOf, settle } from "./pairs";
import { withSeats } from "./seats";
import { refuse } from "@/shared/errors";
import { change, find, forgetGuests, get, newRow, put, type DemoStore, type Ref, type Values } from "./store";
import { saveTable } from "./tables";

/** The couple and godparents sit together, so the first of them brings a table along. */
export function ensurePartyTable(store: DemoStore, seatsOfNewGuest: number): void {
  if (partyTable(store) !== null) return;
  const seats = seatsOf(partyGuests(store)) + seatsOfNewGuest;
  saveTable(store, null, {
    table_type: "wedding_party",
    capacity: Math.min(MAX_TABLE_SEATS, Math.max(DEFAULT_TABLE_CAPACITY.wedding_party, seats)),
  });
}

/** What the history says about a new guest. */
const addedSummary = (guest: DemoGuest, partner: DemoGuest | null) =>
  partner ? `Added guest ${guest.name} with plus-one ${partner.name}` : `Added guest ${guest.name}`;

function seatedSummary(store: DemoStore, guest: DemoGuest): string {
  const table = find(store, "tables", guest.table_id);
  const linked = partnerOf(store, guest);
  return table
    ? `Seated ${guest.name}${linked ? ` and ${linked.name}` : ""} at table ${table.table_number}`
    : `Removed ${guest.name} from their table`;
}

/** What a form sent about a guest, with their children's menus apart. */
function writeGuest(guest: DemoGuest, { partner: _partner, children_menus: menus, ...values }: Values): void {
  Object.assign(guest, values);
  if (menus === undefined) return;
  const chosen = menus as DemoGuest["children_menus"];
  guest.children_menus = childMenusFor(chosen.length, chosen);
}

const childrenIn = (body: Values) => (body.children_menus as unknown[] | undefined)?.length ?? 0;

export function addGuest(store: DemoStore, body: Values): DemoGuest {
  const guest = newRow(store, "guests", {});
  if (isCoupleType(body.guest_type as GuestType))
    throw new Error(`Only one ${plainText(body.guest_type)} can be added`);
  const partner = body.partner ? newRow(store, "guests", body.partner as Values) : null;
  const children = childrenIn(body);
  ensureChildrenFit(children);
  if (requiresConfirmedRsvp((body.guest_type ?? guest.guest_type) as GuestType))
    ensurePartyTable(store, 1 + children + (partner ? 1 : 0));
  const refs: Ref[] = [guest, partner].filter((one) => !!one).map((one) => ["guests", one.id]);
  change(store, {
    action: "create",
    summary: () => addedSummary(guest, partner),
    refs,
    work: () =>
      withSeats(store, () => {
        writeGuest(guest, body);
        put(store, ["guests", guest.id], guest);
        if (partner) link(store, guest, partner);
        else settle(store, guest);
      }),
  });
  return guest;
}

export function editGuest(store: DemoStore, id: number, body: Values): DemoGuest {
  const guest = get(store, "guests", id);
  const partner = body.partner ? newRow(store, "guests", body.partner as Values) : null;
  const children = childrenIn(body);
  if (children > guest.children_count) ensureChildrenFit(children + (partnerOf(store, guest)?.children_count ?? 0));
  if (requiresConfirmedRsvp((body.guest_type ?? guest.guest_type) as GuestType)) ensurePartyTable(store, 0);
  const onlySeated = Object.keys(body).every((field) => field === "table_id");
  change(store, {
    action: "update",
    summary: () => (onlySeated ? seatedSummary(store, guest) : `Edited guest ${guest.name}`),
    refs: pair(store, guest),
    work: () =>
      withSeats(store, () => {
        const wasParty = requiresConfirmedRsvp(guest.guest_type);
        writeGuest(guest, body);
        // The yes and the seat of a godparent go with the type.
        if (wasParty && !requiresConfirmedRsvp(guest.guest_type))
          Object.assign(guest, { rsvp_status: body.rsvp_status ?? "pending", table_id: body.table_id ?? null });
        if (partner) link(store, guest, partner);
        else settle(store, guest);
      }),
  });
  return guest;
}

/** A guest and another change tables, each with who comes with them. */
export function swapSeats(store: DemoStore, id: number, otherId: number): DemoGuest {
  const [guest, other] = [get(store, "guests", id), get(store, "guests", otherId)];
  if ([guest, other].some(({ guest_type }) => requiresConfirmedRsvp(guest_type))) throw refuse(422, "weddingPartyOnly");
  change(store, {
    action: "update",
    summary: `Swapped the seats of ${guest.name} and ${other.name}`,
    refs: [...pair(store, guest), ...pair(store, other)],
    work: () =>
      withSeats(store, () => {
        [guest.table_id, other.table_id] = [other.table_id, guest.table_id];
        settle(store, guest);
        settle(store, other);
      }),
  });
  return guest;
}

export function deleteGuest(store: DemoStore, id: number, query: URLSearchParams) {
  const guest = get(store, "guests", id);
  const partner = partnerOf(store, guest);
  if (partner && query.get("keep_plus_one") === "true") {
    partner.gift_amount ??= guest.gift_amount;
    partner.gift_amount_eur ??= guest.gift_amount_eur;
    unpairGuests(store, id);
  }
  const gone = new Set(pair(store, guest).map(([, guestId]) => guestId));
  store.rows.guests = store.rows.guests.filter((guest) => !gone.has(guest.id));
  forgetGuests(store, gone);
  return { ok: true };
}

export function setRsvp(store: DemoStore, id: number, { status, keep_message: keep }: Values): DemoGuest {
  const guest = get(store, "guests", id);
  change(store, {
    action: "update",
    summary: `Set RSVP of ${plainText(guest.name)} to ${plainText(status)}`,
    refs: pair(store, guest),
    work: () => {
      settle(store, Object.assign(guest, { rsvp_status: status }));
      if (keep === false) for (const [, one] of pair(store, guest)) get(store, "guests", one).rsvp_message = null;
    },
  });
  return guest;
}

/** Links a guest to a plus-one: a new one, or somebody already on the list. */
export function pairGuests(store: DemoStore, id: number, body: Values): DemoGuest {
  const guest = get(store, "guests", id);
  const partner = body.new_partner
    ? newRow(store, "guests", body.new_partner as Values)
    : get(store, "guests", Number(body.partner_guest_id));
  ensureChildrenFit(guest.children_count + partner.children_count);
  change(store, {
    action: "update",
    summary: `Paired ${guest.name} with ${partner.name}`,
    refs: [
      ["guests", guest.id],
      ["guests", partner.id],
    ],
    work: () => withSeats(store, () => link(store, guest, partner, body.rsvp_status)),
  });
  return guest;
}

export function unpairGuests(store: DemoStore, id: number): DemoGuest {
  const guest = get(store, "guests", id);
  const partner = partnerOf(store, guest);
  if (!partner) throw new Error("Not found");
  change(store, {
    action: "update",
    summary: `Unpaired ${guest.name} from their plus-one`,
    refs: [
      ["guests", guest.id],
      ["guests", partner.id],
    ],
    work: () => [guest, partner].forEach((one) => Object.assign(one, { partner_id: null, plus_one: false })),
  });
  return guest;
}
