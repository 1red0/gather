import { recordChange, type ChangeInput } from "@/server/audit/record";
import { snapshot, type Snapshot } from "@/server/audit/snapshots";

import { fitWeddingPartyTable } from "@/features/seating/server/tables";
import type { DB } from "@/server/db";
import { withSeatsFor } from "@/server/db/seats";

import { findGuest, findLinkedGuest, type Executor } from "./guest-store";

/**
 * A change to guests, in a transaction: the wedding party's table gets the
 * chairs it needs, and no other table more people than chairs.
 */
export const changeSeated = <T>(db: DB, work: (trx: Executor) => Promise<T>): Promise<T> =>
  db.transaction().execute((trx) =>
    withSeatsFor(trx, async () => {
      const result = await work(trx);
      await fitWeddingPartyTable(trx);
      return result;
    }),
  );

/** The guests with these ids, as the history names them. */
export const guestRefs = (ids: Array<number | null | undefined>) =>
  ids.filter((id): id is number => typeof id === "number").map((id) => ({ table: "guests" as const, id }));

/** Snapshot of a guest and whoever is linked to them. */
export async function snapshotPair(
  db: Executor,
  guestId: number,
  extra: Array<number | null> = [],
): Promise<Snapshot[]> {
  const guest = await findGuest(db, guestId);
  const linked = guest ? await findLinkedGuest(db, guest) : null;
  return snapshot(db, guestRefs([guestId, linked?.id, ...extra]));
}

/** Records a change to guests, those in `before` and the `added` ones, so Undo can put them back; answers with the entry's id. */
export async function recordGuestChange(
  db: Executor,
  change: Pick<ChangeInput, "action" | "entityId" | "summary" | "before">,
  added: Array<number | null | undefined> = [],
): Promise<number | null> {
  const after = await snapshot(db, guestRefs([...change.before.map(({ id }) => id), ...added]));
  return recordChange(db, { ...change, entity: "guests", after });
}
