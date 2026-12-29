import { ERASED_NAME } from "@/shared/domain/erased-guest";

import type { AnyDb } from "./any-db";

/*
 * Whoever leaves the guest list leaves the wedding's history too, at once and
 * for good (GDPR, article 17; the privacy notice promises it). Every change
 * that involved them loses their row and their name; what it says about other
 * guests stays, and can still be undone.
 */

type Row = Record<string, unknown>;

interface Snap {
  table: string;
  id: number;
  row: Row | null;
}

export interface StoredChange {
  id: number;
  action: string;
  entity: string;
  entity_id: number | null;
  summary: string;
  before: Snap[];
  after: Snap[];
}

/** The same as the table holds it. */
interface StoredRow extends Omit<StoredChange, "before" | "after"> {
  before_rows: string;
  after_rows: string;
}

/** recordChange() cuts a summary here, perhaps in the middle of a name. */
export const SUMMARY_LENGTH = 500;

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isGuest = (snap: Snap) => snap.table === "guests";
const same = (left: unknown, right: unknown) => JSON.stringify(left ?? null) === JSON.stringify(right ?? null);

/** The names each guest has had, old ones included. */
function namesIn(changes: StoredChange[], wanted: (id: number) => boolean): Set<string> {
  const names = new Set<string>();
  for (const change of changes) {
    for (const snap of [...change.before, ...change.after]) {
      const name = snap.row?.name;
      if (isGuest(snap) && wanted(snap.id) && typeof name === "string" && name) names.add(name);
    }
  }
  return names;
}

function withoutNames(summary: string, erased: Set<string>, others: Set<string>): string {
  // Longest first, the others' names among them: erasing "Ana" leaves "Ana Maria" alone.
  const all = [...new Set([...erased, ...others])].sort((a, b) => b.length - a.length);
  if (!all.length) return summary;
  let text = summary.replace(
    new RegExp(`(?<![\\p{L}\\p{N}])(?:${all.map(escaped).join("|")})(?![\\p{L}\\p{N}])`, "gu"),
    (name) => (erased.has(name) ? ERASED_NAME : name),
  );
  if (summary.length >= SUMMARY_LENGTH) {
    const cut = [...erased]
      .flatMap((name) => Array.from({ length: name.length - 1 }, (_, i) => name.slice(0, i + 1)))
      .filter((part) => text.endsWith(` ${part}`));
    if (cut.length) text = text.slice(0, -Math.max(...cut.map((part) => part.length))) + ERASED_NAME;
  }
  return text;
}

/** Who is off the list, and the names they had. */
interface Erased {
  gone: (id: unknown) => boolean;
  names: Set<string>;
  /** Those that nobody on the list has or had. */
  onlyTheirs: Set<string>;
  others: Set<string>;
}

function whoIsGone(changes: StoredChange[], present: ReadonlyMap<number, string>): Erased {
  const gone = (id: unknown) => typeof id === "number" && !present.has(id);
  const names = namesIn(changes, gone);
  const others = new Set([...namesIn(changes, (id) => present.has(id)), ...present.values()]);
  return { gone, names, others, onlyTheirs: new Set([...names].filter((name) => !others.has(name))) };
}

/** A guest's row without what ties it to someone who is gone. */
function untied(row: Row, gone: Erased["gone"]): Row {
  return {
    ...row,
    // The plus-one flag goes with the link, as when a pair is unlinked.
    ...(gone(row.partner_id) && { partner_id: null, plus_one: 0 }),
    ...(gone(row.rsvp_group_id) && { rsvp_group_id: null }),
  };
}

const withoutGone = (snaps: Snap[], gone: Erased["gone"]): Snap[] =>
  snaps
    .filter((snap) => !(isGuest(snap) && gone(snap.id)))
    .map((snap) => (isGuest(snap) && snap.row ? { ...snap, row: untied(snap.row, gone) } : snap));

/** Leaves only the records that differ from before to after. */
function onlyDifferent(before: Snap[], after: Snap[]): Pick<StoredChange, "before" | "after"> {
  const rowIn = (snaps: Snap[], { table, id }: Snap) =>
    snaps.find((snap) => snap.table === table && snap.id === id)?.row;
  const differs = (snap: Snap) => !same(rowIn(before, snap), rowIn(after, snap));
  return { before: before.filter(differs), after: after.filter(differs) };
}

/** Who deleted how many, and when; not whom. */
const deletedGuests = (count: number) => ({
  entity_id: null,
  summary: `Deleted ${count} ${count === 1 ? "guest" : "guests"}`,
});

/** What a change was about, without who is gone. */
function untitled({ entity, entity_id, summary }: StoredChange, isAboutGone: boolean, erased: Erased) {
  if (entity !== "guests") return { entity_id, summary };
  return {
    entity_id: erased.gone(entity_id) ? null : entity_id,
    // A name two guests share is only taken out where the erased one was involved.
    summary: withoutNames(summary, isAboutGone ? erased.names : erased.onlyTheirs, erased.others),
  };
}

/** A change without the guests who are gone; null when it was about nobody else and goes altogether. */
function forgetIn(change: StoredChange, erased: Erased): StoredChange | null {
  const isGone = (snap: Snap) => isGuest(snap) && erased.gone(snap.id);
  const about = new Set([...change.before, ...change.after].filter(isGone).map((snap) => snap.id));
  const before = withoutGone(change.before, erased.gone);
  const after = withoutGone(change.after, erased.gone);
  if (about.size === 0 && same(before, change.before) && same(after, change.after))
    return { ...change, ...untitled(change, false, erased) };
  const left = onlyDifferent(before, after);
  if (left.before.length || left.after.length)
    return { ...change, ...left, ...untitled(change, about.size > 0, erased) };
  return change.action === "delete" ? { ...change, ...left, ...deletedGuests(about.size) } : null;
}

/**
 * What the history becomes without these guests: the changes to rewrite, and
 * the ids of those that were about nobody else and go altogether.
 */
export function forget(
  changes: StoredChange[],
  present: ReadonlyMap<number, string>,
): { rewritten: StoredChange[]; removed: number[] } {
  const erased = whoIsGone(changes, present);
  const forgotten = changes.map((change) => [change, forgetIn(change, erased)] as const);
  return {
    rewritten: forgotten.flatMap(([change, left]) => (left && !same(left, change) ? [left] : [])),
    removed: forgotten.flatMap(([change, left]) => (left ? [] : [change.id])),
  };
}

/** Erases from a wedding's history every guest who is no longer on its list. Run it in the transaction that deletes them. */
// The migration that erases earlier deletions runs it too, outside the app's typed database.
export async function forgetGoneGuests(db: AnyDb, eventId: number): Promise<void> {
  const guests: Array<{ id: number; name: string }> = await db
    .selectFrom("guests")
    .select(["id", "name"])
    .where("event_id", "=", eventId)
    .execute();
  const rows: StoredRow[] = await db
    .selectFrom("audit_log")
    .select(["id", "action", "entity", "entity_id", "summary", "before_rows", "after_rows"])
    .where("event_id", "=", eventId)
    .where((eb) =>
      eb.or([
        eb("entity", "=", "guests"),
        eb("before_rows", "like", '%"guests"%'),
        eb("after_rows", "like", '%"guests"%'),
      ]),
    )
    .execute();
  const changes = rows.map(({ before_rows, after_rows, ...row }) => ({
    ...row,
    before: JSON.parse(before_rows) as Snap[],
    after: JSON.parse(after_rows) as Snap[],
  }));
  const { rewritten, removed } = forget(changes, new Map(guests.map(({ id, name }) => [id, name])));

  for (const { id, entity_id, summary, before, after } of rewritten) {
    await db
      .updateTable("audit_log")
      .set({ entity_id, summary, before_rows: JSON.stringify(before), after_rows: JSON.stringify(after) })
      .where("event_id", "=", eventId)
      .where("id", "=", id)
      .execute();
  }
  for (let start = 0; start < removed.length; start += 500) {
    await db
      .deleteFrom("audit_log")
      .where("event_id", "=", eventId)
      .where("id", "in", removed.slice(start, start + 500))
      .execute();
  }
}
