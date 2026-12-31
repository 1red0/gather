import type { Selectable } from "kysely";

import { HISTORY_ABOUT, type HistoryFilter, RSVP_ACTOR } from "@/shared/domain/history";
import { matchesSearch } from "@/shared/domain/search";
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
export interface Readable {
  receipts: boolean;
  budget: boolean;
}

/** The summaries that name the wedding's budget, their undo's too (features/event/server/wedding-budget.ts). */
const BUDGET_SUMMARIES = ["%Set the wedding budget to %", "%Removed the wedding budget"];

/** The changes someone may read about. */
function readable(db: Executor, { receipts, budget }: Readable) {
  let query = db.selectFrom("audit_log");
  if (!receipts) query = query.where("entity", "!=", "attachments");
  if (!budget) for (const summary of BUDGET_SUMMARIES) query = query.where("summary", "not like", summary);
  return query;
}

type Changes = ReturnType<typeof readable>;

/** The changes that touched any of these guests, as snapshots.ts writes them. */
const touching = (query: Changes, guests: number[]) =>
  query.where((is) =>
    is.or(
      guests.flatMap((id) =>
        (["before_rows", "after_rows"] as const).map((rows) => is(rows, "like", `%{"table":"guests","id":${id},%`)),
      ),
    ),
  );

function narrowed(query: Changes, { actor, about, guest }: HistoryFilter): Changes {
  let narrow = query;
  if (actor) narrow = narrow.where("actor", "=", actor);
  if (about) narrow = narrow.where("entity", "in", [...HISTORY_ABOUT[about]]);
  if (about === "answers") narrow = narrow.where("actor", "=", RSVP_ACTOR);
  // What the couple did about the guests: the answers have a choice of their own.
  if (about === "guests") narrow = narrow.where("actor", "!=", RSVP_ACTOR);
  return guest ? touching(narrow, [guest]) : narrow;
}

/** With more guests of that name than this, only what the changes say themselves is searched. */
const FEW_GUESTS = 25;

/**
 * The changes that name what was searched for, or touched a guest called so: a
 * move says who sat where only in its rows. The letters are compared here, as
 * the databases don't agree on what "ș" is like.
 */
async function findByName(db: Executor, query: Changes, words: string): Promise<number[]> {
  const guests = (await db.selectFrom("guests").select(["id", "name"]).execute()).filter(({ name }) =>
    matchesSearch(name, words),
  );
  const [all, theirs] = await Promise.all([
    query.select(["id", "summary"]).execute(),
    guests.length > 0 && guests.length <= FEW_GUESTS
      ? touching(
          query,
          guests.map(({ id }) => id),
        )
          .select("id")
          .execute()
      : [],
  ]);
  const found = [...all.filter(({ summary }) => matchesSearch(summary, words)), ...theirs].map(({ id }) => id);
  return [...new Set(found)].sort((left, right) => right - left);
}

/**
 * The latest changes. Without `receipts`, nothing in them tells that an expense
 * has files; without `budget`, what the wedding may cost isn't among them (the
 * other amounts are taken out of every answer: budget-access.ts).
 */
export async function listHistory(
  db: Executor,
  { offset, limit }: { offset: number; limit: number },
  may: Readable,
  filter: HistoryFilter = {},
): Promise<HistoryEntry[]> {
  const query = narrowed(readable(db, may), filter);
  const found = filter.q ? (await findByName(db, query, filter.q)).slice(offset, offset + limit) : null;
  if (found?.length === 0) return [];
  const page = found ? query.where("id", "in", found) : query.offset(offset).limit(limit);
  const rows = await page.selectAll().orderBy("id", "desc").execute();
  if (may.receipts) return rows.map(toEntry);
  const visible = (snaps: Snapshot[]) => snaps.filter((snap) => snap.table !== "attachments");
  return rows.map(toEntry).map((entry) => ({ ...entry, before: visible(entry.before), after: visible(entry.after) }));
}

/** Everyone who changed something, by name. */
export async function listActors(db: Executor, may: Readable): Promise<string[]> {
  const rows = await readable(db, may).select("actor").distinct().execute();
  return rows.map(({ actor }) => actor).sort((left, right) => left.localeCompare(right));
}
