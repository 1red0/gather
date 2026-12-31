/** What the demo's history starts with: changes really made, so they can be reverted. */
import { LISTS } from "./demo-lists";
import { pair, partnerOf } from "./pairs";
import { change, get, type DemoStore } from "./store";
import { RSVP_ACTOR } from "@/shared/domain/history";
import { itemAt } from "@/shared/item-at";

const HOUR = 3_600_000;
const hoursAgo = (hours: number, actor: string) => ({ actor, at: Date.now() - hours * HOUR });

function guestNamed({ rows }: DemoStore, name: string) {
  const guest = rows.guests.find((one) => one.name === name);
  if (!guest) throw new Error(`The demo has no guest named ${name}`);
  return guest;
}

function orderedRings(store: DemoStore): void {
  const rings = get(store, "tasks", 8);
  rings.done = false;
  change(store, {
    action: "update",
    summary: `Edited ${LISTS.tasks.describe(rings)}`,
    refs: [["tasks", rings.id]],
    work: () => Object.assign(rings, { done: true }),
    by: hoursAgo(52, "mihai"),
  });
}

function guestAnswered(store: DemoStore): void {
  const guest = guestNamed(store, "Cosmin Albu");
  guest.rsvp_status = "pending";
  change(store, {
    action: "update",
    summary: `${guest.name} replied through their RSVP link: will attend`,
    refs: [["guests", guest.id]],
    work: () => Object.assign(guest, { rsvp_status: "yes" }),
    by: hoursAgo(27, RSVP_ACTOR),
  });
}

function pairSeated(store: DemoStore): void {
  const guest = guestNamed(store, "Mirela Oprea");
  const both = [guest, partnerOf(store, guest)].filter((one) => !!one);
  const table = itemAt(store.rows.tables, 7);
  for (const one of both) one.table_id = null;
  change(store, {
    action: "update",
    summary: `Seated ${both.map((one) => one.name).join(" and ")} at table ${table.table_number}`,
    refs: pair(store, guest),
    work: () => both.forEach((one) => Object.assign(one, { table_id: table.id })),
    by: hoursAgo(3, "ana"),
  });
}

export function makeFirstChanges(store: DemoStore): void {
  orderedRings(store);
  guestAnswered(store);
  pairSeated(store);
}
