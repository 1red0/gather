import { refuse } from "@/shared/errors";
import { MAX_TABLE_SEATS } from "@/shared/domain/enums";

import { seatsOf } from "./pairs";
import type { DemoStore } from "./store";

const seatedCount = ({ rows }: DemoStore, tableId: number) =>
  seatsOf(rows.guests.filter((guest) => guest.table_id === tableId));

const withoutChair = (store: DemoStore) =>
  new Map(store.rows.tables.map(({ id, capacity }) => [id, Math.max(0, seatedCount(store, id) - capacity)]));

/** Runs a change that seats people: the couple's table grows with them, and any other refuses more than it has chairs. */
export function withSeats(store: DemoStore, work: () => void): void {
  const before = withoutChair(store);
  work();
  const party = store.rows.tables.find((table) => table.table_type === "wedding_party");
  if (party) party.capacity = Math.max(party.capacity, Math.min(MAX_TABLE_SEATS, seatedCount(store, party.id)));
  const after = withoutChair(store);
  const full = store.rows.tables.find(({ id }) => (after.get(id) ?? 0) > (before.get(id) ?? 0) && id !== party?.id);
  if (!full) return;
  const { id, table_number: number, capacity: seats } = full;
  throw refuse(409, "tableFull", { number, people: seatedCount(store, id), seats });
}
