import type { Updateable } from "kysely";

import { refuse } from "@/shared/errors";
import { audited } from "@/server/audit/record";
import type { DB } from "@/server/db";
import type { TableRow, TablesTable } from "@/server/db/tables/seating";
import {
  DEFAULT_TABLE_CAPACITY,
  MAX_TABLE_SEATS,
  SINGLE_TABLE_TYPES,
  type TableType,
  WEDDING_PARTY_TABLE_NUMBER,
} from "@/shared/domain/enums";
import {
  type SeveralTables,
  type TableCreate,
  tableCreateSchema,
  type TableUpdate,
} from "@/shared/domain/schemas/tables";
import { itemAt } from "@/shared/item-at";

import { tracked, type WithChange } from "./room-changes";
import { countSeated, type Executor, getTable, summarizeTables, tableLabel, type TableSummary } from "./table-summary";
import { seatWeddingParty, weddingPartyGuests } from "./wedding-party";

export async function ensureSingleTableType(db: Executor, type: TableType, excludeId?: number): Promise<void> {
  if (!SINGLE_TABLE_TYPES.includes(type)) return;
  let query = db.selectFrom("tables").select("id").where("table_type", "=", type);
  if (excludeId !== undefined) query = query.where("id", "!=", excludeId);
  if (await query.executeTakeFirst()) {
    const label = type === "parents" ? "parents" : "wedding party";
    throw refuse(409, "onlyOneTable", { type: label });
  }
}

/** The numbers of the other tables, and the one kept for the wedding party. */
export async function takenNumbers(db: Executor, current: TableRow | null): Promise<Set<number>> {
  let query = db.selectFrom("tables").select("table_number");
  if (current) query = query.where("id", "!=", current.id);
  const rows = await query.execute();
  return new Set([WEDDING_PARTY_TABLE_NUMBER, ...rows.map((row) => row.table_number)]);
}

/** The lowest number a table that isn't the wedding party's can have. */
export function lowestFree(taken: ReadonlySet<number>): number {
  let free = WEDDING_PARTY_TABLE_NUMBER + 1;
  while (taken.has(free)) free++;
  return free;
}

function weddingPartyNumber(wanted: number | null | undefined): number {
  const number = wanted ?? WEDDING_PARTY_TABLE_NUMBER;
  if (number === WEDDING_PARTY_TABLE_NUMBER) return number;
  throw refuse(422, "weddingPartyNumber", { number: WEDDING_PARTY_TABLE_NUMBER });
}

/**
 * The number a table gets: always 1 for the wedding party table; otherwise
 * the one asked for, which must be free and not 1, or else the lowest free one.
 */
async function pickTableNumber(
  db: Executor,
  type: TableType,
  wanted: number | null | undefined,
  current: TableRow | null,
): Promise<number> {
  if (type === "wedding_party") return weddingPartyNumber(wanted);
  const taken = await takenNumbers(db, current);
  const kept = current?.table_type === "wedding_party" ? null : current?.table_number;
  const number = wanted ?? kept ?? lowestFree(taken);
  if (number === WEDDING_PARTY_TABLE_NUMBER) throw refuse(409, "numberKept", { number });
  if (taken.has(number)) throw refuse(409, "numberTaken", { number });
  return number;
}

/** Adds a table, inside the caller's transaction. */
export async function addTable(trx: Executor, input: TableCreate): Promise<TableSummary> {
  await ensureSingleTableType(trx, input.table_type);
  // A new wedding party table seats the couple and godparents at once.
  const party = input.table_type === "wedding_party" ? await weddingPartyGuests(trx, null) : { refs: [], seats: 0 };
  return audited(trx, { action: "create", entity: "tables", refs: party.refs }, async () => {
    const table_number = await pickTableNumber(trx, input.table_type, input.table_number, null);
    const table = await trx
      .insertInto("tables")
      .values({ ...input, table_number })
      .returningAll()
      .executeTakeFirstOrThrow();
    await seatWeddingParty(
      trx,
      table,
      party.refs.map((ref) => ref.id),
      party.seats,
    );
    return {
      result: itemAt(await summarizeTables(trx, [table]), 0),
      summary: `Added ${tableLabel(table)}`,
      entityId: table.id,
      created: [{ table: "tables", id: table.id }],
    };
  });
}

/**
 * Adds the wedding party table when there is none, with room for the couple and
 * godparents on the list and `newSeats` more; answers whether it had to. It has
 * a history entry of its own, so call it before taking the snapshots of a change
 * that needs the table.
 */
export async function ensureWeddingPartyTable(trx: Executor, newSeats = 0): Promise<boolean> {
  if (await trx.selectFrom("tables").select("id").where("table_type", "=", "wedding_party").executeTakeFirst())
    return false;
  const { seats } = await weddingPartyGuests(trx, null);
  const capacity = Math.min(MAX_TABLE_SEATS, Math.max(DEFAULT_TABLE_CAPACITY.wedding_party, seats + newSeats));
  await addTable(trx, tableCreateSchema.parse({ table_type: "wedding_party", capacity }));
  return true;
}

/** Gives the wedding party's table a chair for everyone there, as far as a table goes; a history entry of its own. */
export async function fitWeddingPartyTable(trx: Executor): Promise<void> {
  const table = await trx.selectFrom("tables").selectAll().where("table_type", "=", "wedding_party").executeTakeFirst();
  if (!table) return;
  const capacity = Math.min(MAX_TABLE_SEATS, await countSeated(trx, table.id));
  if (capacity <= table.capacity) return;
  const refs = [{ table: "tables" as const, id: table.id }];
  await audited(trx, { action: "update", entity: "tables", refs }, async () => {
    await trx.updateTable("tables").set({ capacity }).where("id", "=", table.id).execute();
    return { result: undefined, summary: `Edited ${tableLabel(table)}` };
  });
}

export const createTable = (db: DB, input: TableCreate): Promise<TableSummary> =>
  db.transaction().execute((trx) => addTable(trx, input));

/** Adds guest tables that are all alike, with the lowest free numbers, as one change that Undo takes back at once. */
export async function addTables(db: DB, { count, capacity }: SeveralTables): Promise<WithChange<{ added: number }>> {
  return tracked(db, (trx, change) =>
    audited(trx, { action: "create", entity: "tables", refs: [], onRecorded: change.record }, async () => {
      const taken = await takenNumbers(trx, null);
      const rows = Array.from({ length: count }, () => {
        const table_number = lowestFree(taken);
        taken.add(table_number);
        return tableCreateSchema.parse({ table_number, capacity });
      });
      const added = await trx
        .insertInto("tables")
        .values(rows.map((row) => ({ ...row, table_number: Number(row.table_number) })))
        .returning("id")
        .execute();
      return {
        result: { added: added.length },
        summary: `Added ${count} ${count === 1 ? "table" : "tables"} with ${capacity} seats each`,
        created: added.map(({ id }) => ({ table: "tables", id })),
      };
    }),
  );
}

/** The seats a changed table gets; a new type without a seat count brings that type's usual number. */
async function newCapacity(
  trx: Executor,
  table: TableRow,
  type: TableType,
  wanted: number | null | undefined,
): Promise<number> {
  const capacity = wanted ?? (type === table.table_type ? table.capacity : DEFAULT_TABLE_CAPACITY[type]);
  const people = await countSeated(trx, table.id);
  // A table with too many already can still be renamed.
  if (capacity < table.capacity && capacity < people)
    throw refuse(409, "tableTooSmall", { number: table.table_number, people });
  return capacity;
}

/** The couple and godparents need their table for as long as they are on the list. */
async function ensurePartyIsGone(trx: Executor): Promise<void> {
  if ((await weddingPartyGuests(trx, null)).refs.length > 0) throw refuse(409, "weddingPartyStays");
}

export async function updateTable(db: DB, id: number, changes: TableUpdate): Promise<TableSummary> {
  return db.transaction().execute(async (trx) => {
    const table = await getTable(trx, id);
    if (changes.table_type === null) throw refuse(422, "tableTypeNeeded");
    const targetType = changes.table_type ?? table.table_type;
    await ensureSingleTableType(trx, targetType, id);

    const capacity = await newCapacity(trx, table, targetType, changes.capacity);
    if (table.table_type === "wedding_party" && targetType !== "wedding_party") await ensurePartyIsGone(trx);
    // Becoming the wedding party table seats the couple and godparents there.
    const party = targetType === "wedding_party" ? await weddingPartyGuests(trx, id) : { refs: [], seats: 0 };

    const table_number = await pickTableNumber(trx, targetType, changes.table_number, table);
    const patch: Updateable<TablesTable> = { table_type: targetType, capacity, table_number };
    if (changes.name !== undefined) patch.name = changes.name || null;
    if (changes.notes !== undefined) patch.notes = changes.notes;
    return audited(
      trx,
      { action: "update", entity: "tables", refs: [{ table: "tables", id }, ...party.refs] },
      async () => {
        const updated = await trx
          .updateTable("tables")
          .set(patch)
          .where("id", "=", id)
          .returningAll()
          .executeTakeFirstOrThrow();
        await seatWeddingParty(
          trx,
          updated,
          party.refs.map((ref) => ref.id),
          party.seats,
        );
        return { result: itemAt(await summarizeTables(trx, [updated]), 0), summary: `Edited ${tableLabel(updated)}` };
      },
    );
  });
}

/** Deletes a table; guests seated there become unassigned. */
export async function deleteTable(db: DB, id: number): Promise<{ ok: true }> {
  await db.transaction().execute(async (trx) => {
    const table = await getTable(trx, id);
    const seated = await trx.selectFrom("guests").select("id").where("table_id", "=", id).execute();
    const refs = [
      { table: "tables" as const, id },
      ...seated.map((guest) => ({ table: "guests" as const, id: guest.id })),
    ];
    await audited(trx, { action: "delete", entity: "tables", refs }, async () => {
      await trx.updateTable("guests").set({ table_id: null }).where("table_id", "=", id).execute();
      await trx.deleteFrom("tables").where("id", "=", id).execute();
      const unseated = seated.length ? `; ${seated.length} guest${seated.length === 1 ? "" : "s"} unseated` : "";
      return { result: undefined, summary: `Deleted ${tableLabel(table)}${unseated}`, entityId: id };
    });
  });
  return { ok: true };
}
