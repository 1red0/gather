import { refuse } from "@/shared/errors";
import { undoSummary } from "@/shared/domain/undo-summary";

import { currentEventId } from "../actor";
import { forgetGoneGuests } from "../db/forget-guests";
import { withSeatsFor } from "../db/seats";
import { type HistoryEntry, loadEntry } from "./history";
import { recordChange } from "./record";
import { restoreRows } from "./restore-rows";
import { type Executor, refKey, type Row, snapshot, type Snapshot, unchangedSince } from "./snapshots";
import { refuseHomelessFiles, removeFilesOf } from "./undo-files";
import { checkFits, PLACE_COLUMNS } from "./undo-rules";

/** The entry to undo; throws when it can't be, or not any more. */
async function findUndoable(db: Executor, id: number): Promise<HistoryEntry> {
  const entry = await loadEntry(db, id);
  if (entry.undone_at !== null) throw refuse(409, "alreadyUndone");
  if (!entry.after.length) throw refuse(409, "guestsErased");
  return entry;
}

/**
 * The entry without the files that were deleted for good since then (the rest
 * still comes back), and the rows it is about as they are now.
 */
async function withoutLostFiles(
  db: Executor,
  entry: HistoryEntry,
): Promise<{ entry: HistoryEntry; current: Snapshot[] }> {
  const current = await snapshot(db, entry.after);
  const lost = new Set(current.filter((snap) => snap.table === "attachments" && !snap.row).map(refKey));
  const kept = (snaps: Snapshot[]) => snaps.filter((snap) => !lost.has(refKey(snap)));
  if (!kept(current).length) throw refuse(409, "fileErased");
  return { entry: { ...entry, before: kept(entry.before), after: kept(entry.after) }, current: kept(current) };
}

/** The last change of a row since an entry: the one to take back first. */
async function changeSince(db: Executor, entry: HistoryEntry, { table, id }: Snapshot): Promise<number | undefined> {
  const later = await db
    .selectFrom("audit_log")
    .select("id")
    .where("id", ">", entry.id)
    .where("undone_at", "is", null)
    .where("after_rows", "like", `%"table":"${table}","id":${id},%`)
    .orderBy("id", "desc")
    .limit(1)
    .executeTakeFirst();
  return later?.id;
}

/** Throws when a row was changed again after the entry, naming it and the change to take back first. */
async function refuseChangedAgain(db: Executor, entry: HistoryEntry, current: Snapshot[]): Promise<void> {
  const expected = new Map(entry.after.map((snap) => [refKey(snap), snap.row]));
  const changed = current.find((snap) => !unchangedSince(snap.row, expected.get(refKey(snap)) ?? null));
  if (!changed) return;
  const change = await changeSince(db, entry, changed);
  const at = change === undefined ? {} : { change };
  const row = changed.row ?? expected.get(refKey(changed)) ?? {};
  if (changed.table === "tables") throw refuse(409, "tableChangedSince", { number: Number(row.table_number), ...at });
  const name = row.name ?? row.title;
  if (typeof name === "string" && name) throw refuse(409, "namedChangedSince", { name, ...at });
  throw refuse(409, "changedSince", at);
}

/**
 * Deleting a venue takes it off the event too. Undoing that gives the event
 * only its place back, and only where no other was picked since: the rest of
 * its details have nothing to do with it.
 */
function withOnlyItsPlace(entry: HistoryEntry, current: Snapshot[]): HistoryEntry {
  if (entry.entity !== "venues") return entry;
  const event = (snaps: Snapshot[]) => snaps.find((snap) => snap.table === "event_details")?.row;
  const [before, after, now] = [event(entry.before), event(entry.after), event(current)];
  if (!before || !after || !now) return entry;
  const places = PLACE_COLUMNS.filter((column) => now[column] === after[column]).map(
    (column): [string, Row[string]] => [column, before[column] ?? null],
  );
  const replaced = (snaps: Snapshot[], row: Row) =>
    snaps.map((snap) => (snap.table === "event_details" ? { ...snap, row } : snap));
  return {
    ...entry,
    before: replaced(entry.before, { ...now, ...Object.fromEntries(places) }),
    after: replaced(entry.after, now),
  };
}

/** The rows that the change created, which undoing it takes away. */
function createdRows(entry: HistoryEntry, current: Snapshot[]): Snapshot[] {
  const existed = new Set(entry.before.filter((snap) => snap.row).map(refKey));
  return current.filter((snap) => snap.row && !existed.has(refKey(snap)));
}

/** What was undone, and the entry of the undo itself: undoing that one brings the change back. */
type Undone = HistoryEntry & { redo_id: number | null };

/**
 * Puts the rows of a history entry back the way they were before it, inside
 * the caller's transaction, and records the undo as its own entry.
 */
export const undoChange = (db: Executor, id: number, dialect: "sqlite" | "postgres"): Promise<Undone> =>
  withSeatsFor(db, () => putBack(db, id, dialect));

/** The undo itself, whoever gets a chair back with it. */
async function putBack(db: Executor, id: number, dialect: "sqlite" | "postgres"): Promise<Undone> {
  const { entry: found, current } = await withoutLostFiles(db, await findUndoable(db, id));
  const entry = withOnlyItsPlace(found, current);
  await refuseChangedAgain(db, entry, current);
  await checkFits(db, entry.before);

  const created = createdRows(entry, current);
  const payments = await restoreRows(db, { current, created, before: entry.before }, dialect);
  const files = await removeFilesOf(db, created);
  await refuseHomelessFiles(
    db,
    entry.before.filter((snap) => snap.table === "attachments"),
  );

  const known = new Set(current.map(refKey));
  const redo_id = await recordChange(db, {
    action: "undo",
    entity: entry.entity,
    entityId: entry.entity_id,
    summary: undoSummary(entry.summary),
    before: [...current, ...files.filter((file) => !known.has(refKey(file)))],
    after: await snapshot(db, [...entry.after, ...payments, ...files]),
  });
  await db.updateTable("audit_log").set({ undone_at: Date.now() }).where("id", "=", id).execute();
  const undone = await loadEntry(db, id);
  // Undoing that a guest was added deletes them, so they are erased like any deleted guest.
  if (created.some((snap) => snap.table === "guests")) await forgetGoneGuests(db, currentEventId());
  return { ...undone, redo_id };
}
