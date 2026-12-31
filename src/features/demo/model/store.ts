/**
 * What the demo keeps while the page is open: the rows of the invented wedding
 * and the history of what a visitor changed. Every function takes it first.
 */
import { refuse } from "@/shared/errors";
import type { ApiRecord } from "@/shared/client/api";
import { undoSummary } from "@/shared/domain/undo-summary";
import { itemAt } from "@/shared/item-at";

import { BLANK, type DemoRow, type DemoRows, type DemoTable } from "./blank-rows";

export type Values = Record<string, unknown>;
/** Which row a change is about. */
export type Ref = [table: DemoTable, id: number];

interface Snap {
  table: DemoTable;
  id: number;
  row: ApiRecord | null;
}
export interface Change {
  id: number;
  at: number;
  actor: string;
  action: "create" | "update" | "delete" | "undo";
  entity: DemoTable;
  entity_id: number | null;
  summary: string;
  before: Snap[];
  after: Snap[];
  undone_at: number | null;
}
export interface DemoStore {
  rows: DemoRows;
  /** The newest change comes first. */
  history: Change[];
  lastId: number;
  lastChange: number;
}

/** The name the visitor's changes are recorded under. */
export const DEMO_USERNAME = "demo";

export const newStore = (rows: DemoRows): DemoStore => ({ rows, history: [], lastId: 1000, lastChange: 0 });

export const nextId = (store: DemoStore) => ++store.lastId;

export const find = <Name extends DemoTable>(
  { rows }: DemoStore,
  table: Name,
  id: number | null,
): DemoRow<Name> | undefined => (rows[table] as ApiRecord[]).find((row) => row.id === id);

export function get<Name extends DemoTable>(store: DemoStore, table: Name, id: number): DemoRow<Name> {
  const row = find(store, table, id);
  if (!row) throw new Error("Not found");
  return row;
}

export const newRow = <Name extends DemoTable>(store: DemoStore, table: Name, values: Values) =>
  ({ id: nextId(store), ...structuredClone(BLANK[table]), ...values }) as DemoRow<Name>;

/** Adds a row, replaces the one with its id, or takes it out when `row` is null. */
export function put({ rows }: DemoStore, [table, id]: Ref, row: ApiRecord | null): void {
  const list: ApiRecord[] = rows[table];
  const at = list.findIndex((one) => one.id === id);
  if (!row) list.splice(at, at < 0 ? 0 : 1);
  else if (at >= 0) list[at] = row;
  else {
    list.push(row);
    list.sort((a, b) => a.id - b.id);
  }
}

const same = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right);

const snap = (store: DemoStore, [table, id]: Ref): Snap => ({
  table,
  id,
  row: structuredClone(find(store, table, id) ?? null),
});

interface ChangeMade {
  action: Change["action"];
  /** A function when it names what the change itself writes. */
  summary: string | (() => string);
  /** The rows it touches; the first is the one the history names. */
  refs: Ref[];
  work: () => void;
  /** Who made it and when: the visitor, now, unless it says otherwise. */
  by?: { actor: string; at: number };
}

/** Runs a change of these rows and writes it in the history; answers with the entry's id, or null when nothing changed. */
export function change(store: DemoStore, { action, summary, refs, work, by }: ChangeMade): number | null {
  const before = refs.map((ref) => snap(store, ref));
  try {
    work();
  } catch (refused) {
    // As in the app, a refused change leaves nothing behind.
    for (const { table, id, row } of before) put(store, [table, id], structuredClone(row));
    throw refused;
  }
  const after = refs.map((ref) => snap(store, ref));
  if (same(before, after)) return null;
  store.history.unshift({
    id: ++store.lastChange,
    ...(by ?? { actor: DEMO_USERNAME, at: Date.now() }),
    action,
    entity: itemAt(refs, 0)[0],
    entity_id: itemAt(refs, 0)[1],
    summary: typeof summary === "string" ? summary : summary(),
    before,
    after,
    undone_at: null,
  });
  return store.lastChange;
}

export function undo(store: DemoStore, id: number): Change & { redo_id: number | null } {
  const entry = store.history.find((one) => one.id === id);
  if (!entry) throw refuse(404, "changeNotFound");
  if (entry.undone_at !== null) throw refuse(409, "alreadyUndone");
  if (entry.after.some((then) => !same(then.row, find(store, then.table, then.id) ?? null)))
    throw refuse(409, "changedSince");
  const redo_id = change(store, {
    action: "undo",
    summary: undoSummary(entry.summary),
    refs: entry.before.map(({ table, id: rowId }) => [table, rowId]),
    work: () => entry.before.forEach((then) => put(store, [then.table, then.id], structuredClone(then.row))),
  });
  entry.undone_at = Date.now();
  return { ...entry, redo_id };
}

/** A row as the History page lists its fields: lists inside it (payments, fees) aren't fields. */
const readable = (one: Snap) => ({
  ...one,
  row: one.row && Object.fromEntries(Object.entries(one.row).filter(([, value]) => !Array.isArray(value))),
});

export const readableHistory = ({ history }: DemoStore) =>
  history.map((entry) => ({ ...entry, before: entry.before.map(readable), after: entry.after.map(readable) }));

/** As in the app, whoever is deleted leaves the history too. */
export function forgetGuests(store: DemoStore, gone: Set<number>): void {
  store.history = store.history.filter(
    (entry) => !entry.before.some((one) => one.table === "guests" && gone.has(one.id)),
  );
}
