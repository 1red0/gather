import { getTable } from "@/features/seating/server/table-summary";
import { snapshot } from "@/server/audit/snapshots";
import type { DB } from "@/server/db";
import { requiresConfirmedRsvp } from "@/shared/domain/enums";
import type { PickedChange, PickedGuestsChange } from "@/shared/domain/schemas/picked-guests";
import { refuse } from "@/shared/errors";

import { pickedSummary } from "../model/picked-summary";
import { erase, leavePlusOne } from "./delete-guest";
import { changeSeated, guestRefs, recordGuestChange } from "./guest-history";
import { toGuest, type Guest } from "./guest-model";
import { applyRsvp } from "./guest-rsvp";
import type { Executor } from "./guest-store";
import { applyUpdate } from "./update-guest";

/** The picked guests, and whoever is linked to them. The couple and godparents are changed one by one. */
async function findPicked(trx: Executor, ids: number[]): Promise<{ picked: Guest[]; linked: Guest[] }> {
  const picked = new Set(ids);
  const rows = await trx
    .selectFrom("guests")
    .selectAll()
    .where((eb) => eb.or([eb("id", "in", ids), eb("partner_id", "in", ids)]))
    .orderBy("id")
    .execute();
  const plusOnes = rows.flatMap(({ partner_id }) => partner_id ?? []);
  const brought = plusOnes.length
    ? await trx.selectFrom("guests").selectAll().where("id", "in", plusOnes).execute()
    : [];
  const all = [...new Map([...rows, ...brought].map((row) => [row.id, toGuest(row)])).values()];
  const found = all.filter(({ id }) => picked.has(id));
  if (found.length < picked.size) throw refuse(422, "guestsNotFound");
  if (found.some(({ guest_type }) => requiresConfirmedRsvp(guest_type))) throw refuse(422, "partyOneByOne");
  const isLinked = (guest: Guest) =>
    !picked.has(guest.id) && found.some((one) => one.partner_id === guest.id || guest.partner_id === one.id);
  return { picked: found, linked: all.filter(isLinked) };
}

/** One of each pair: the change to a guest covers whoever is linked to them. */
const onePerPair = (picked: Guest[]) => {
  const brought = new Set(picked.map(({ partner_id }) => partner_id));
  return picked.filter(({ id }) => !brought.has(id));
};

const applyTo = (trx: Executor, guest: Guest, change: PickedChange): Promise<unknown> =>
  "rsvp_status" in change ? applyRsvp(trx, guest, change.rsvp_status) : applyUpdate(trx, guest.id, change);

/** Changes one thing for several guests and their plus-ones, as one change that Undo takes back at once. */
export async function changePickedGuests(
  db: DB,
  { guest_ids, change }: PickedGuestsChange,
): Promise<{ changed: number; change_id: number | null }> {
  const inTransaction = <T>(work: (trx: Executor) => Promise<T>) =>
    // As when they are changed one by one, an answer is always taken.
    "rsvp_status" in change ? db.transaction().execute(work) : changeSeated(db, work);
  return inTransaction(async (trx) => {
    const { picked, linked } = await findPicked(trx, guest_ids);
    const people = [...picked, ...linked];
    const before = await snapshot(trx, guestRefs(people.map(({ id }) => id)));
    for (const guest of onePerPair(picked)) await applyTo(trx, guest, change);
    const table = "table_id" in change && change.table_id !== null ? await getTable(trx, change.table_id) : null;
    const summary = pickedSummary(change, people.length, table?.table_number ?? null);
    const change_id = await recordGuestChange(trx, { action: "update", entityId: null, summary, before });
    return { changed: people.length, change_id };
  });
}

/** Deletes exactly these guests for good; a plus-one who isn't among them stays on the list. */
export async function deletePickedGuests(db: DB, guestIds: number[]): Promise<{ ok: true }> {
  await db.transaction().execute(async (trx) => {
    const { picked, linked } = await findPicked(trx, guestIds);
    for (const guest of picked)
      if (linked.some(({ id, partner_id }) => guest.partner_id === id || partner_id === guest.id))
        await leavePlusOne(trx, guest);
    const ids = picked.map(({ id }) => id);
    await erase(trx, ids, null, `Deleted ${ids.length} ${ids.length === 1 ? "guest" : "guests"}`);
  });
  return { ok: true };
}
