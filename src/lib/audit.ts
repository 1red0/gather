import { AsyncLocalStorage } from "node:async_hooks";

import { sql, type Kysely } from "kysely";

import { SUMMARY_LENGTH, forgetGoneGuests } from "@/lib/db/forget-guests";
import type { Database } from "@/lib/db/types";
import { todayInRomania } from "@/lib/domain/dates";
import { PAID_TABLES, type ReceiptAccess } from "@/lib/domain/enums";
import { HttpError } from "@/lib/errors";

/*
 * Change history. Every write through the API records which rows it touched,
 * as they were before and after, and who made the change. An entry can be
 * undone as long as those rows still look exactly as the change left them.
 * Guests who leave the list are the exception: they are erased from here too
 * (db/forget-guests.ts).
 */

export interface Actor {
  userId: number | null;
  name: string;
  /** A view-only account (the godparents'): the database refuses its writes. */
  readOnly?: boolean;
  /** May manage the wedding's members (services/members.ts). */
  admin?: boolean;
  /** The master account: manages every wedding, part of it or not, and every account. */
  master?: boolean;
  /** What they may do with the wedding's receipts; nothing when left out. */
  receipts?: ReceiptAccess;
  /** The wedding this is about: the only one whose data the database gives or changes (db/event-scope.ts). */
  eventId?: number;
}

const actorStorage = new AsyncLocalStorage<Actor>();

/** Runs `work` with `actor` recorded as the author of any change it makes. */
export function runAs<T>(actor: Actor, work: () => Promise<T>): Promise<T> {
  return actorStorage.run(actor, work);
}

/** Who acts outside runAs(): scripts, and tests that call a service directly. */
export const OUTSIDE_REQUEST: Actor = { userId: null, name: "system" };

export function currentActor(): Actor {
  return actorStorage.getStore() ?? OUTSIDE_REQUEST;
}

/** The wedding the current request is about; throws when there is none. */
export function currentEventId(): number {
  const { eventId } = currentActor();
  if (eventId === undefined) throw new Error("Planning data was asked for with no wedding chosen");
  return eventId;
}

export const AUDITED_TABLES = [
  "tables",
  "venues",
  "attires",
  "decorations",
  "entertainments",
  "photo_videos",
  "other_expenses",
  "payments",
  "attachments",
  "tasks",
  "guests",
  "event_details",
  "room_plan",
  "room_features",
] as const;
export type AuditedTable = (typeof AUDITED_TABLES)[number];

export type Row = Record<string, unknown>;
export interface RowRef {
  table: AuditedTable;
  id: number;
}
export interface Snapshot extends RowRef {
  /** The row's columns, or null when the row does not exist. */
  row: Row | null;
}

type Executor = Kysely<Database>;
// Kysely cannot type queries over a table chosen at runtime.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const untyped = (db: Executor) => db as unknown as Kysely<any>;

/**
 * Columns left out of history: RSVP link tokens are access keys, not planning
 * data, and are never restored by an undo. Nor does a row ever change wedding.
 */
const UNTRACKED_COLUMNS = new Set(["rsvp_token", "event_id"]);

/** Values as they compare across drivers: booleans as 0/1, bigints as numbers. */
function normalizeRow(row: Row): Row {
  const out: Row = {};
  for (const [key, value] of Object.entries(row)) {
    if (UNTRACKED_COLUMNS.has(key)) continue;
    if (typeof value === "boolean") out[key] = value ? 1 : 0;
    else if (typeof value === "string" && (key.endsWith("_at") || key === "at") && /^\d+$/.test(value)) out[key] = Number(value);
    else out[key] = value ?? null;
  }
  return out;
}

const refKey = (ref: RowRef) => `${ref.table}:${ref.id}`;

function uniqueRefs(refs: Array<RowRef | null | undefined>): RowRef[] {
  const seen = new Map<string, RowRef>();
  for (const ref of refs) if (ref) seen.set(refKey(ref), { table: ref.table, id: ref.id });
  return [...seen.values()];
}

export async function snapshot(db: Executor, refs: Array<RowRef | null | undefined>): Promise<Snapshot[]> {
  const out: Snapshot[] = [];
  for (const ref of uniqueRefs(refs)) {
    const row = await untyped(db).selectFrom(ref.table).selectAll().where("id", "=", ref.id).executeTakeFirst();
    out.push({ ...ref, row: row ? normalizeRow(row) : null });
  }
  return out;
}

const sameRow = (left: Row | null, right: Row | null) => JSON.stringify(left) === JSON.stringify(right);

/**
 * Whether a row is still as a history entry left it. Columns added to its
 * table since then don't count while they are empty, nor does a BNR rate that
 * was only found after the change was saved.
 */
function unchangedSince(now: Row | null, then: Row | null): boolean {
  if (!now || !then) return now === then;
  const compared = { ...now };
  for (const [field, value] of Object.entries(now)) {
    if (!(field in then) && value === null) delete compared[field];
    if ((field === "rate" || field === "rest_rate") && field in then && then[field] === null) compared[field] = null;
  }
  return sameRow(compared, then);
}

export interface ChangeInput {
  action: "create" | "update" | "delete" | "undo";
  entity: string;
  entityId: number | null;
  summary: string;
  before: Snapshot[];
  after: Snapshot[];
}

/** Stores a history entry, unless nothing actually changed; returns its id (null when nothing changed). */
export async function recordChange(db: Executor, change: ChangeInput): Promise<number | null> {
  const before = new Map(change.before.map((snap) => [refKey(snap), snap]));
  const after = new Map(change.after.map((snap) => [refKey(snap), snap]));
  const keys = new Set([...before.keys(), ...after.keys()]);
  const changed = [...keys].filter((key) => !sameRow(before.get(key)?.row ?? null, after.get(key)?.row ?? null));
  if (changed.length === 0) return null;

  const pick = (map: Map<string, Snapshot>) =>
    changed.map((key) => {
      const [table, id] = key.split(":");
      return map.get(key) ?? { table: table as AuditedTable, id: Number(id), row: null };
    });
  const actor = currentActor();
  const row = await db
    .insertInto("audit_log")
    .values({
      at: Date.now(),
      user_id: actor.userId,
      actor: actor.name,
      action: change.action,
      entity: change.entity,
      entity_id: change.entityId,
      summary: change.summary.slice(0, SUMMARY_LENGTH),
      before_rows: JSON.stringify(pick(before)),
      after_rows: JSON.stringify(pick(after)),
    })
    .returning("id")
    .executeTakeFirstOrThrow();
  return row.id;
}

/**
 * Snapshots `refs`, runs `work`, snapshots again (plus any rows `work`
 * reports as created) and records the difference as one history entry.
 */
export async function audited<T>(
  db: Executor,
  meta: {
    action: ChangeInput["action"];
    entity: string;
    refs: Array<RowRef | null | undefined>;
    /** Receives the id of the history entry (null when nothing changed), e.g. for an Undo button. */
    onRecorded?: (entryId: number | null) => void;
  },
  work: () => Promise<{ result: T; summary: string; entityId?: number | null; created?: RowRef[]; touched?: RowRef[] }>,
): Promise<T> {
  const before = await snapshot(db, meta.refs);
  const outcome = await work();
  const after = await snapshot(db, [...meta.refs, ...(outcome.created ?? []), ...(outcome.touched ?? [])]);
  const entryId = await recordChange(db, {
    action: meta.action,
    entity: meta.entity,
    entityId: outcome.entityId ?? meta.refs.find(Boolean)?.id ?? outcome.created?.[0]?.id ?? null,
    summary: outcome.summary,
    before,
    after,
  });
  meta.onRecorded?.(entryId);
  return outcome.result;
}

export interface HistoryEntry {
  id: number;
  at: number;
  actor: string;
  action: string;
  entity: string;
  entity_id: number | null;
  summary: string;
  before: Snapshot[];
  after: Snapshot[];
  undone_at: number | null;
}

type AuditRow = Awaited<ReturnType<typeof loadEntry>>;
async function loadEntry(db: Executor, id: number) {
  return db.selectFrom("audit_log").selectAll().where("id", "=", id).executeTakeFirst();
}

/** Stored snapshots, without the columns that had no business in them. */
const readSnapshots = (json: string): Snapshot[] =>
  (JSON.parse(json) as Snapshot[]).map((snap) => ({ ...snap, row: snap.row && normalizeRow(snap.row) }));

function toEntry(row: NonNullable<AuditRow>): HistoryEntry {
  return {
    id: row.id,
    at: Number(row.at),
    actor: row.actor,
    action: row.action,
    entity: row.entity,
    entity_id: row.entity_id,
    summary: row.summary,
    before: readSnapshots(row.before_rows),
    after: readSnapshots(row.after_rows),
    undone_at: row.undone_at == null ? null : Number(row.undone_at),
  };
}

/** The latest changes. Without `receipts`, nothing in them tells that an expense has files. */
export async function listHistory(db: Executor, offset: number, limit: number, receipts: boolean): Promise<HistoryEntry[]> {
  let query = db.selectFrom("audit_log").selectAll();
  if (!receipts) query = query.where("entity", "!=", "attachments");
  const rows = await query.orderBy("id", "desc").offset(offset).limit(limit).execute();
  if (receipts) return rows.map(toEntry);
  const visible = (snaps: Snapshot[]) => snaps.filter((snap) => snap.table !== "attachments");
  return rows.map(toEntry).map((entry) => ({ ...entry, before: visible(entry.before), after: visible(entry.after) }));
}

/** Guests last, because they reference tables and each other. */
const RESTORE_ORDER: readonly AuditedTable[] = AUDITED_TABLES;

/**
 * The summary of an undo. Undoing an undo brings the change back, so it reads
 * "Redid: …", and undoing that reads "Undid: …" again, instead of stacking
 * "Undid: Undid: …" prefixes.
 */
export function undoSummary(summary: string): string {
  if (summary.startsWith("Undid: ")) return `Redid: ${summary.slice(7)}`;
  if (summary.startsWith("Redid: ")) return `Undid: ${summary.slice(7)}`;
  return `Undid: ${summary}`;
}

/** The item, and the payment if it has one, that each of these files belongs to. */
const ownersOf = (file: { item_table: string; item_id: number; payment_id: number | null }): RowRef[] => [
  { table: file.item_table as AuditedTable, id: file.item_id },
  ...(file.payment_id == null ? [] : [{ table: "payments" as const, id: file.payment_id }]),
];

/**
 * Keeps receipts in step with an undo: files of an expense or payment it took
 * away are marked as removed, and it can't bring back a file whose expense or
 * payment is gone. Returns the marked files as they were before.
 */
async function settleFiles(db: Executor, removed: RowRef[], restored: RowRef[]): Promise<Snapshot[]> {
  const gone = new Set(removed.map(refKey));
  const orphans: RowRef[] = [];
  if (gone.size) {
    const files = await db.selectFrom("attachments").select(["id", "item_table", "item_id", "payment_id"]).where("removed_at", "is", null).execute();
    for (const file of files) if (ownersOf(file).some((owner) => gone.has(refKey(owner)))) orphans.push({ table: "attachments", id: file.id });
  }
  const before = await snapshot(db, orphans);
  if (orphans.length) await db.updateTable("attachments").set({ removed_at: Date.now() }).where("id", "in", orphans.map(({ id }) => id)).execute();

  for (const { id } of restored) {
    const file = await db.selectFrom("attachments").selectAll().where("id", "=", id).where("removed_at", "is", null).executeTakeFirst();
    if (file && (await snapshot(db, ownersOf(file))).some((owner) => !owner.row)) {
      throw new HttpError(409, "What this file belonged to was deleted. Bring that back first.");
    }
  }
  return before;
}

/**
 * Puts the rows of a history entry back the way they were before it, inside
 * the caller's transaction, and records the undo as its own entry.
 */
export async function undoChange(db: Executor, id: number, dialect: "sqlite" | "postgres"): Promise<HistoryEntry> {
  const row = await loadEntry(db, id);
  if (!row) throw new HttpError(404, "History entry not found");
  const entry = toEntry(row);
  if (entry.undone_at !== null) throw new HttpError(409, "This change has already been reverted");
  if (!entry.after.length) throw new HttpError(409, "Deleted guests are erased for good and can't be brought back");

  let current = await snapshot(db, entry.after);
  // Files removed long ago are deleted for good: the rest still comes back.
  const lost = new Set(current.filter((snap) => snap.table === "attachments" && !snap.row).map(refKey));
  if (lost.size) {
    const kept = (snap: Snapshot) => !lost.has(refKey(snap));
    current = current.filter(kept);
    if (!current.length) throw new HttpError(409, "This file was deleted for good and can't be brought back");
    entry.before = entry.before.filter(kept);
    entry.after = entry.after.filter(kept);
  }
  const expected = new Map(entry.after.map((snap) => [refKey(snap), snap.row]));
  if (current.some((snap) => !unchangedSince(snap.row, expected.get(refKey(snap)) ?? null))) {
    throw new HttpError(409, "These records were changed again afterwards. Revert the later changes first.");
  }

  const target = new Map(entry.before.map((snap) => [refKey(snap), snap]));
  const ordered = [...entry.before].sort((a, b) => RESTORE_ORDER.indexOf(a.table) - RESTORE_ORDER.indexOf(b.table));
  const q = untyped(db);

  // 1. Detach guest pairs so rows can be removed or rewritten in any order.
  for (const snap of current) {
    if (snap.table === "guests" && snap.row) await q.updateTable("guests").set({ partner_id: null }).where("id", "=", snap.id).execute();
  }
  // 2. Remove rows the change created (guests first).
  for (const snap of [...current].reverse().sort((a, b) => RESTORE_ORDER.indexOf(b.table) - RESTORE_ORDER.indexOf(a.table))) {
    if (snap.row && !target.get(refKey(snap))?.row) await q.deleteFrom(snap.table).where("id", "=", snap.id).execute();
  }
  // 3. Rewrite or re-create rows as they were, with guest pairs still detached.
  const inserted = new Set<AuditedTable>();
  for (const snap of ordered) {
    if (!snap.row) continue;
    const values = snap.table === "guests" ? { ...snap.row, partner_id: null } : { ...snap.row };
    const exists = await q.selectFrom(snap.table).select("id").where("id", "=", snap.id).executeTakeFirst();
    if (exists) {
      const rest: Row = { ...values };
      delete rest.id;
      await q.updateTable(snap.table).set(rest).where("id", "=", snap.id).execute();
    } else {
      await q.insertInto(snap.table).values(values).execute();
      inserted.add(snap.table);
    }
  }
  // An item deleted before payments had rows of their own comes back with its
  // old "paid so far" as one payment, like the ones the migration moved over.
  const restored: RowRef[] = [];
  for (const snap of ordered) {
    const item_table = PAID_TABLES.find((table) => table === snap.table);
    if (!item_table || !snap.row || !inserted.has(snap.table) || "currency" in snap.row || !(Number(snap.row.amount_paid) > 0)) continue;
    const payment = await db
      .insertInto("payments")
      .values({ item_table, item_id: snap.id, paid_on: todayInRomania(), amount: Number(snap.row.amount_paid), currency: "RON", rate: null, note: null })
      .returning("id")
      .executeTakeFirstOrThrow();
    restored.push({ table: "payments", id: payment.id });
  }
  // 4. Re-link guest pairs.
  for (const snap of ordered) {
    if (snap.table === "guests" && snap.row?.partner_id != null) {
      await q.updateTable("guests").set({ partner_id: snap.row.partner_id }).where("id", "=", snap.id).execute();
    }
  }
  if (dialect === "postgres") {
    for (const table of inserted) {
      await sql`SELECT setval(pg_get_serial_sequence(${table}, 'id'), COALESCE((SELECT MAX(id) FROM ${sql.table(table)}), 0) + 1, false)`.execute(db);
    }
  }

  const files = await settleFiles(
    db,
    current.filter((snap) => snap.row && !target.get(refKey(snap))?.row),
    ordered.filter((snap) => snap.table === "attachments"),
  );
  current.push(...files.filter((file) => !current.some((snap) => refKey(snap) === refKey(file))));

  const after = await snapshot(db, [...entry.after, ...restored, ...files]);
  await recordChange(db, {
    action: "undo",
    entity: entry.entity,
    entityId: entry.entity_id,
    summary: undoSummary(entry.summary),
    before: current,
    after,
  });
  await db.updateTable("audit_log").set({ undone_at: Date.now() }).where("id", "=", id).execute();
  const undone = toEntry((await loadEntry(db, id))!);
  // Undoing that a guest was added deletes them, so they are erased like any deleted guest.
  if (current.some((snap) => snap.table === "guests" && snap.row && !target.get(refKey(snap))?.row)) await forgetGoneGuests(db, currentEventId());
  return undone;
}
