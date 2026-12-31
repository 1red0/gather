import type { Kysely } from "kysely";

import type { Database } from "../db/types";
import type { AnyDb } from "@/server/db/any-db";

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
  "day_moments",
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

export type Executor = Kysely<Database>;

/** For a table chosen at runtime. */
export const untyped = (db: Executor) => db as unknown as AnyDb;

/**
 * Columns left out of history: RSVP link tokens are access keys, not planning
 * data, and are never restored by an undo; nor does it take back that a link
 * was sent. And a row never changes wedding.
 */
const UNTRACKED_COLUMNS = new Set(["rsvp_token", "rsvp_sent", "event_id"]);

/** Values as they compare across drivers: booleans as 0/1, bigints as numbers. */
export function normalizeRow(row: Row): Row {
  const out: Row = {};
  for (const [key, value] of Object.entries(row)) {
    if (UNTRACKED_COLUMNS.has(key)) continue;
    if (typeof value === "boolean") out[key] = value ? 1 : 0;
    else if (typeof value === "string" && (key.endsWith("_at") || key === "at") && /^\d+$/.test(value))
      out[key] = Number(value);
    else out[key] = value ?? null;
  }
  return out;
}

export const refKey = (ref: RowRef) => `${ref.table}:${ref.id}`;

function uniqueRefs(refs: Array<RowRef | null | undefined>): RowRef[] {
  const seen = new Map<string, RowRef>();
  for (const ref of refs) if (ref) seen.set(refKey(ref), { table: ref.table, id: ref.id });
  return [...seen.values()];
}

/** How many rows one query asks for. */
const AT_ONCE = 500;

export async function snapshot(db: Executor, refs: Array<RowRef | null | undefined>): Promise<Snapshot[]> {
  const wanted = uniqueRefs(refs);
  const found = new Map<string, Row>();
  for (const [table, ofTable] of Map.groupBy(wanted, (ref) => ref.table)) {
    for (let start = 0; start < ofTable.length; start += AT_ONCE) {
      const ids = ofTable.slice(start, start + AT_ONCE).map(({ id }) => id);
      const rows: Row[] = await untyped(db).selectFrom(table).selectAll().where("id", "in", ids).execute();
      for (const row of rows) found.set(refKey({ table, id: Number(row.id) }), normalizeRow(row));
    }
  }
  return wanted.map((ref) => ({ ...ref, row: found.get(refKey(ref)) ?? null }));
}

export const sameRow = (left: Row | null, right: Row | null) => JSON.stringify(left) === JSON.stringify(right);

/**
 * Whether a row is still as a history entry left it. Columns added to its
 * table since then don't count while they are empty, nor does a BNR rate that
 * was only found after the change was saved.
 */
export function unchangedSince(now: Row | null, then: Row | null): boolean {
  if (!now || !then) return now === then;
  const added = (field: string, value: unknown) => !(field in then) && value === null;
  const foundLater = (field: string) => (field === "rate" || field === "rest_rate") && then[field] === null;
  const compared = Object.entries(now)
    .filter(([field, value]) => !added(field, value))
    .map(([field, value]) => [field, foundLater(field) ? null : value]);
  return sameRow(Object.fromEntries(compared) as Row, then);
}
