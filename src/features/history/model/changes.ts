import { currencyOf } from "@/features/expenses/model/item-money";
import { humanize, plainText } from "@/shared/client/format";
import { formatAmount } from "@/shared/client/money";
import { t } from "@/shared/i18n";

type Row = Record<string, unknown>;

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

const HIDDEN_FIELDS = new Set(["id", "partner_id", "rsvp_responded_at", "item_table", "item_id"]);

const rowBefore = (entry: Entry, { table, id }: Snapshot): Row | null =>
  entry.before.find((snap) => snap.table === table && snap.id === id)?.row ?? null;

function show(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "string" && /^[a-z]+(_[a-z]+)*$/.test(value)) return humanize(value);
  return plainText(value) || JSON.stringify(value);
}

/** A file is added or removed by marking its row; the rest of the row never changes. */
function fileLines(before: Row | null, file: Row | null): string[] {
  if (!file || file.removed_at === before?.removed_at) return [];
  return [`${plainText(file.file_name)}: ${file.removed_at == null ? t("added") : t("removed")}`];
}

/** What a record is called: a payment by its amount, the others by their name or title. */
function nameOf({ table, id }: Snapshot, row: Row): string {
  if (table === "payments")
    return t("Payment of {amount}", { amount: formatAmount(Number(row.amount), currencyOf(row)) });
  return plainText(row.name ?? row.title) || `#${id}`;
}

/** The fields that differ between two versions of a record. */
const fieldLines = (name: string, before: Row, after: Row): string[] =>
  Object.entries(after)
    .filter(([field, value]) => !HIDDEN_FIELDS.has(field) && JSON.stringify(value) !== JSON.stringify(before[field]))
    .map(([field, value]) => `${name}: ${humanize(field)} ${show(before[field])} → ${show(value)}`);

function recordLines(before: Row | null, snap: Snapshot): string[] {
  const after = snap.row;
  if (snap.table === "attachments") return fileLines(before, after);
  if (after && before) return fieldLines(nameOf(snap, { ...before, ...after }), before, after);
  if (after) return [`${nameOf(snap, after)}: ${t("added")}`];
  return before ? [`${nameOf(snap, before)}: ${t("removed")}`] : [];
}

/** What changed, line by line, in each record an entry touched. */
export const changeLines = (entry: Entry): string[] =>
  entry.after.flatMap((after) => recordLines(rowBefore(entry, after), after));

/** Who deleted guests, and when: the guests themselves are erased. */
export const isErased = (entry: Entry): boolean => entry.after.length === 0;

/** Taking this back deletes a guest it added, and with them everything the history says about them. */
export const erasesGuest = (entry: Entry): boolean =>
  entry.after.some((after) => after.table === "guests" && after.row !== null && !rowBefore(entry, after));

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
