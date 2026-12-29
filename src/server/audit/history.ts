import type { Selectable } from "kysely";

import { HttpError } from "@/shared/errors";

import type { AuditLogTable } from "../db/tables/weddings";
import { type Executor, normalizeRow, type Snapshot } from "./snapshots";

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

/** Stored snapshots, without the columns that had no business in them. */
const readSnapshots = (json: string): Snapshot[] =>
  (JSON.parse(json) as Snapshot[]).map((snap) => ({ ...snap, row: snap.row && normalizeRow(snap.row) }));

function toEntry(row: Selectable<AuditLogTable>): HistoryEntry {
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

export async function loadEntry(db: Executor, id: number): Promise<HistoryEntry> {
  const row = await db.selectFrom("audit_log").selectAll().where("id", "=", id).executeTakeFirst();
  if (!row) throw new HttpError(404, "History entry not found");
  return toEntry(row);
}

/** The latest changes. Without `receipts`, nothing in them tells that an expense has files. */
export async function listHistory(
  db: Executor,
  offset: number,
  limit: number,
  receipts: boolean,
): Promise<HistoryEntry[]> {
  let query = db.selectFrom("audit_log").selectAll();
  if (!receipts) query = query.where("entity", "!=", "attachments");
  const rows = await query.orderBy("id", "desc").offset(offset).limit(limit).execute();
  if (receipts) return rows.map(toEntry);
  const visible = (snaps: Snapshot[]) => snaps.filter((snap) => snap.table !== "attachments");
  return rows.map(toEntry).map((entry) => ({ ...entry, before: visible(entry.before), after: visible(entry.after) }));
}
