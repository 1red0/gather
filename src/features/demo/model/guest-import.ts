/** Adds a list of guests to the demo, as one change (src/features/guests/server/import-guests.ts). */
import { childMenusFor, requiresConfirmedRsvp } from "@/shared/domain/enums";
import type { ImportedGuest } from "@/shared/domain/schemas/guest-import";

import type { DemoGuest } from "./blank-rows";
import { ensurePartyTable } from "./guests";
import { link, settle } from "./pairs";
import { withSeats } from "./seats";
import { change, newRow, put, type DemoStore, type Ref, type Values } from "./store";

const refTo = (guest: DemoGuest): Ref => ["guests", guest.id];

export function importGuests(store: DemoStore, body: Values): { added: number; change_id: number | null } {
  const added = (body.guests as ImportedGuest[]).map(({ partner, children_count, ...values }) => ({
    guest: newRow(store, "guests", { ...values, children_menus: childMenusFor(children_count) }),
    plusOne: partner && newRow(store, "guests", partner),
  }));
  const godparents = added.filter(({ guest }) => requiresConfirmedRsvp(guest.guest_type));
  if (godparents.length > 0) ensurePartyTable(store, godparents.length * 2);
  const refs = added.flatMap(({ guest, plusOne }) => (plusOne ? [refTo(guest), refTo(plusOne)] : [refTo(guest)]));
  const change_id = change(store, {
    action: "create",
    summary: `Imported ${refs.length} ${refs.length === 1 ? "guest" : "guests"}`,
    refs,
    work: () =>
      withSeats(store, () => {
        for (const { guest, plusOne } of added) {
          put(store, refTo(guest), guest);
          if (plusOne) link(store, guest, plusOne);
          else settle(store, guest);
        }
      }),
  });
  return { added: refs.length, change_id };
}
