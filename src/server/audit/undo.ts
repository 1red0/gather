import { undoSummary } from "@/shared/domain/undo-summary";
import { HttpError } from "@/shared/errors";

import { currentEventId } from "../actor";
import { forgetGoneGuests } from "../db/forget-guests";
import { type HistoryEntry, loadEntry } from "./history";
import { recordChange } from "./record";
import { restoreRows } from "./restore-rows";
import { type Executor, refKey, snapshot, type Snapshot, unchangedSince } from "./snapshots";
import { refuseHomelessFiles, removeFilesOf } from "./undo-files";

/** The entry to undo; throws when it can't be, or not any more. */
async function findUndoable(db: Executor, id: number): Promise<HistoryEntry> {
  const entry = await loadEntry(db, id);
  if (entry.undone_at !== null) throw new HttpError(409, "This change has already been reverted");
  if (!entry.after.length) throw new HttpError(409, "Deleted guests are erased for good and can't be brought back");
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
  if (!kept(current).length) throw new HttpError(409, "This file was deleted for good and can't be brought back");
  return { entry: { ...entry, before: kept(entry.before), after: kept(entry.after) }, current: kept(current) };
}

/** Throws when a row was changed again after the entry. */
function refuseChangedAgain(entry: HistoryEntry, current: Snapshot[]): void {
  const expected = new Map(entry.after.map((snap) => [refKey(snap), snap.row]));
  if (current.some((snap) => !unchangedSince(snap.row, expected.get(refKey(snap)) ?? null)))
    throw new HttpError(409, "These records were changed again afterwards. Revert the later changes first.");
}

/** The rows that the change created, which undoing it takes away. */
function createdRows(entry: HistoryEntry, current: Snapshot[]): Snapshot[] {
  const existed = new Set(entry.before.filter((snap) => snap.row).map(refKey));
  return current.filter((snap) => snap.row && !existed.has(refKey(snap)));
}

/**
 * Puts the rows of a history entry back the way they were before it, inside
 * the caller's transaction, and records the undo as its own entry.
 */
export async function undoChange(db: Executor, id: number, dialect: "sqlite" | "postgres"): Promise<HistoryEntry> {
  const { entry, current } = await withoutLostFiles(db, await findUndoable(db, id));
  refuseChangedAgain(entry, current);

  const created = createdRows(entry, current);
  const payments = await restoreRows(db, { current, created, before: entry.before }, dialect);
  const files = await removeFilesOf(db, created);
  await refuseHomelessFiles(
    db,
    entry.before.filter((snap) => snap.table === "attachments"),
  );

  const known = new Set(current.map(refKey));
  await recordChange(db, {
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
  return undone;
}
