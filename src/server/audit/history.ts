import type { Selectable } from "kysely";

import { refuse } from "@/shared/errors";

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
  if (!row) throw refuse(404, "changeNotFound");
  return toEntry(row);
}

/** What of the history someone may read about. */
interface Readable {
  receipts: boolean;
  budget: boolean;
}

/** The summaries that name the wedding's budget, their undo's too (features/event/server/wedding-budget.ts). */
const BUDGET_SUMMARIES = ["%Set the wedding budget to %", "%Removed the wedding budget"];

/**
 * The latest changes. Without `receipts`, nothing in them tells that an expense
 * has files; without `budget`, what the wedding may cost isn't among them (the
 * other amounts are taken out of every answer: budget-access.ts).
 */
export async function listHistory(
  db: Executor,
  offset: number,
  limit: number,
  { receipts, budget }: Readable,
): Promise<HistoryEntry[]> {
  let query = db.selectFrom("audit_log").selectAll();
  if (!receipts) query = query.where("entity", "!=", "attachments");
  if (!budget) for (const summary of BUDGET_SUMMARIES) query = query.where("summary", "not like", summary);
  const rows = await query.orderBy("id", "desc").offset(offset).limit(limit).execute();
  if (receipts) return rows.map(toEntry);
  const visible = (snaps: Snapshot[]) => snaps.filter((snap) => snap.table !== "attachments");
  return rows.map(toEntry).map((entry) => ({ ...entry, before: visible(entry.before), after: visible(entry.after) }));
}
