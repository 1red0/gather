import type { Kysely } from "kysely";

import type { Database } from "../db/types";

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

export type Executor = Kysely<Database>;

// Kysely cannot type queries over a table chosen at runtime.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const untyped = (db: Executor) => db as unknown as Kysely<any>;

/**
 * Columns left out of history: RSVP link tokens are access keys, not planning
 * data, and are never restored by an undo. Nor does a row ever change wedding.
 */
const UNTRACKED_COLUMNS = new Set(["rsvp_token", "event_id"]);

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

export async function snapshot(db: Executor, refs: Array<RowRef | null | undefined>): Promise<Snapshot[]> {
  const out: Snapshot[] = [];
  for (const ref of uniqueRefs(refs)) {
    const row = await untyped(db).selectFrom(ref.table).selectAll().where("id", "=", ref.id).executeTakeFirst();
    out.push({ ...ref, row: row ? normalizeRow(row) : null });
  }
  return out;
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
