import { currencyOf } from "@/features/expenses/model/item-money";
import { tableTitle } from "@/features/seating/model/seating";
import { isoDay, plainText } from "@/shared/client/format";
import { formatAmount } from "@/shared/client/money";
import { RSVP_ACTOR } from "@/shared/domain/history";
import type { Guest, SeatingTable, Venue } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

import { fieldLabel, isShown, type Names, type Row, valueText } from "./field-text";

/** A record as it was; no row before it was made and after it was deleted. */
interface Snapshot {
  table: string;
  id: number;
  row: Row | null;
}

/** One change in the history (GET /api/v1/history). */
export interface Entry {
  id: number;
  at: number;
  actor: string;
  action: string;
  entity: string;
  summary: string;
  before: Snapshot[];
  after: Snapshot[];
  undone_at: number | null;
}

/** Changes made by no member in particular; everyone else is a username. */
const ACTOR_LABELS = new Set([RSVP_ACTOR, "Master account"]);

export const actorName = (actor: string): string => (ACTOR_LABELS.has(actor) ? t(actor) : actor);

/** The entries of each day, in the order they came: the newest first. */
export function byDay(entries: Entry[]): Array<{ day: string; entries: Entry[] }> {
  const days = Map.groupBy(entries, ({ at }) => isoDay(new Date(at)));
  return [...days].map(([day, ofDay]) => ({ day, entries: ofDay }));
}

const rowBefore = (entry: Entry, { table, id }: Snapshot): Row | null =>
  entry.before.find((snap) => snap.table === table && snap.id === id)?.row ?? null;

/** A file is added or removed by marking its row; the rest of the row never changes. */
function fileLines(before: Row | null, file: Row | null): string[] {
  if (!file || file.removed_at === before?.removed_at) return [];
  return [`${plainText(file.file_name)}: ${file.removed_at == null ? t("added") : t("removed")}`];
}

/** What a record is called: a payment by its amount, a table by its number, the others by their name or title. */
function nameOf({ table, id }: Snapshot, row: Row): string {
  if (table === "payments")
    return t("Payment of {amount}", { amount: formatAmount(Number(row.amount), currencyOf(row)) });
  if (table === "tables")
    return tableTitle({ id, table_number: Number(row.table_number ?? id), name: plainText(row.name) || null });
  return plainText(row.name) || plainText(row.title) || plainText(row.description);
}

const differs = (before: Row, after: Row, field: string) =>
  JSON.stringify(after[field]) !== JSON.stringify(before[field]);

/** Where a table stands says nothing in metres. */
const isOnPlan = (field: string) => field.startsWith("plan_");

/** The fields that differ between two versions of a record, in words. */
function fieldLines(table: string, before: Row, after: Row, names: Names): string[] {
  const fields = Object.keys(after).filter((field) => differs(before, after, field) && isShown(field, after));
  const lines = fields
    .filter((field) => !isOnPlan(field))
    .map((field) => {
      const [then, now] = [before[field], after[field]].map((value) => valueText(table, field, value, names));
      return `${fieldLabel(table, field)}: ${then} → ${now}`;
    });
  return fields.some(isOnPlan) ? [...lines, t("its place on the room plan")] : lines;
}

function recordLines(before: Row | null, snap: Snapshot, names: Names): string[] {
  const after = snap.row;
  if (snap.table === "attachments") return fileLines(before, after);
  const title = nameOf(snap, { ...before, ...after });
  const named = (text: string) => (title ? `${title}: ${text}` : text);
  if (after && before) return fieldLines(snap.table, before, after, names).map(named);
  if (after) return [named(t("added"))];
  return before ? [named(t("removed"))] : [];
}

/** What changed, line by line, in each record an entry touched. */
export const changeLines = (entry: Entry, names: Names): string[] =>
  entry.after.flatMap((after) => recordLines(rowBefore(entry, after), after, names));

/** The lists whose records the history mentions by id. */
export interface Listed {
  tables: SeatingTable[];
  guests: Guest[];
  venues: Venue[];
}

/** What the ids in these entries stand for: as on the lists now, or as last seen for a table or venue since deleted. */
export function namesFor(entries: Entry[], { tables, guests, venues }: Listed): Names {
  const seen = entries.toReversed().flatMap(({ before, after }) => [...before, ...after]);
  const gone = (table: string) =>
    seen.flatMap((snap) => (snap.table === table && snap.row ? [[snap.id, nameOf(snap, snap.row)] as const] : []));
  return {
    tables: new Map([...gone("tables"), ...tables.map((table) => [table.id, tableTitle(table)] as const)]),
    guests: new Map(guests.map(({ id, name }) => [id, name])),
    venues: new Map([...gone("venues"), ...venues.map(({ id, name }) => [id, name] as const)]),
  };
}

/** Who deleted guests, and when: the guests themselves are erased. */
export const isErased = (entry: Entry): boolean => entry.after.length === 0;

/**
 * The guests an entry added. Taking it back deletes them, and with them
 * everything the history says about them.
 */
export const addedGuests = (entry: Entry): string[] =>
  entry.after.flatMap((after) =>
    after.table === "guests" && after.row && !rowBefore(entry, after) ? [plainText(after.row.name)] : [],
  );

const isGoneFile = (snap: Snapshot) => snap.table === "attachments" && !snap.row;

/** Whether it deleted a file permanently. */
export const deletesFile = (entry: Entry): boolean => entry.after.some(isGoneFile);

/** Files deleted permanently, by id. */
export const goneFiles = (entries: Entry[]): Set<number> =>
  new Set(entries.flatMap(({ after }) => after.filter(isGoneFile).map(({ id }) => id)));

/** Only about files that are gone for good: there is nothing left to undo. */
const isFinal = ({ after }: Entry, gone: Set<number>): boolean =>
  after.length > 0 && after.every((snap) => snap.table === "attachments" && gone.has(snap.id));

export const canBeUndone = (entry: Entry, gone: Set<number>): boolean =>
  !entry.undone_at && !isErased(entry) && !isFinal(entry, gone);

/** An undo entry that took a change back: undoing it brings the change back again. */
export const isUndo = (entry: Entry): boolean => entry.action === "undo" && !entry.summary.startsWith("Redid: ");
