/** Who is invited to the demo's church and City Hall ceremonies. */
import { requiresConfirmedRsvp } from "@/shared/domain/enums";

import type { DemoGuest } from "./blank-rows";
import { partnerOf } from "./pairs";
import { change, type DemoStore, type Values } from "./store";

const CEREMONIES = {
  church: { ticked: "attends_church", answer: "church_answer", name: "church" },
  city_hall: { ticked: "attends_city_hall", answer: "city_hall_answer", name: "City Hall" },
};

export function setCeremony(store: DemoStore, body: Values): DemoGuest[] {
  const { ceremony, guest_ids } = body as { ceremony: keyof typeof CEREMONIES; guest_ids: number[] };
  const { ticked, answer, name } = CEREMONIES[ceremony];
  const { guests } = store.rows;
  const comes = (guest: DemoGuest) =>
    requiresConfirmedRsvp(guest.guest_type) ||
    guest_ids.includes(guest.id) ||
    guest_ids.includes(partnerOf(store, guest)?.id ?? 0);
  const changed = guests.filter((guest) => guest[ticked] !== comes(guest));
  if (changed.length) {
    change(store, {
      action: "update",
      summary: `Invited ${guests.filter(comes).length} guests to the ${name} ceremony`,
      refs: changed.map((guest) => ["guests", guest.id]),
      work: () => changed.forEach((guest) => Object.assign(guest, { [ticked]: !guest[ticked], [answer]: null })),
    });
  }
  return guests.filter((guest) => guest[ticked]);
}
