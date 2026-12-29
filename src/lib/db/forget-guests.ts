import type { Kysely } from "kysely";

/*
 * Whoever leaves the guest list leaves the wedding's history too, at once and
 * for good (GDPR, article 17; the privacy notice promises it). Every change
 * that involved them loses their row and their name; what it says about other
 * guests stays, and can still be undone.
 */

/** Stands in for the name of an erased guest; translateSummary() shows it in the reader's language. */
export const ERASED_NAME = "(deleted guest)";

interface Snap {
  table: string;
  id: number;
  row: Record<string, unknown> | null;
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

/**
 * What the history becomes without these guests: the changes to rewrite, and
 * the ids of those that were about nobody else and go altogether.
 */
export function forget(
  changes: StoredChange[],
  present: ReadonlyMap<number, string>,
): { rewritten: StoredChange[]; removed: number[] } {
  const gone = (id: unknown) => typeof id === "number" && !present.has(id);
  const erased = namesIn(changes, gone);
  const others = new Set([...namesIn(changes, (id) => present.has(id)), ...present.values()]);
  const onlyErased = new Set([...erased].filter((name) => !others.has(name)));
  const rewritten: StoredChange[] = [];
  const removed: number[] = [];

  const clean = (snaps: Snap[]): Snap[] =>
    snaps
      .filter((snap) => !(isGuest(snap) && gone(snap.id)))
      .map((snap) => {
        if (!isGuest(snap) || !snap.row) return snap;
        const row = { ...snap.row };
        // The plus-one flag goes with the link, as when a pair is unlinked.
        if (gone(row.partner_id)) Object.assign(row, { partner_id: null, plus_one: 0 });
        if (gone(row.rsvp_group_id)) row.rsvp_group_id = null;
        return { ...snap, row };
      });

  for (const change of changes) {
    const about = new Set(
      [...change.before, ...change.after].filter((snap) => isGuest(snap) && gone(snap.id)).map((snap) => snap.id),
    );
    let before = clean(change.before);
    let after = clean(change.after);
    const touched = about.size > 0 || !same(before, change.before) || !same(after, change.after);
    if (touched) {
      const rowIn = (snaps: Snap[], { table, id }: Snap) =>
        snaps.find((snap) => snap.table === table && snap.id === id)?.row;
      const differs = (snap: Snap) => !same(rowIn(before, snap), rowIn(after, snap));
      [before, after] = [before.filter(differs), after.filter(differs)];
      if (!before.length && !after.length) {
        if (change.action === "delete") {
          // Who deleted how many, and when; not whom.
          rewritten.push({
            ...change,
            entity_id: null,
            summary: `Deleted ${about.size} ${about.size === 1 ? "guest" : "guests"}`,
            before,
            after,
          });
        } else {
          removed.push(change.id);
        }
        continue;
      }
    }
    // A name two guests share is only taken out where the erased one was involved.
    const summary =
      change.entity === "guests"
        ? withoutNames(change.summary, about.size ? erased : onlyErased, others)
        : change.summary;
    if (touched || summary !== change.summary) {
      const entity_id = change.entity === "guests" && gone(change.entity_id) ? null : change.entity_id;
      rewritten.push({ ...change, entity_id, summary, before, after });
    }
  }
  return { rewritten, removed };
}

/** Erases from a wedding's history every guest who is no longer on its list. Run it in the transaction that deletes them. */
// The migration that erases earlier deletions runs it too, outside the app's typed database.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function forgetGoneGuests(db: Kysely<any>, eventId: number): Promise<void> {
  const guests = await db.selectFrom("guests").select(["id", "name"]).where("event_id", "=", eventId).execute();
  const rows = await db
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
  const changes = rows.map(
    ({ before_rows, after_rows, ...row }) =>
      ({ ...row, before: JSON.parse(before_rows), after: JSON.parse(after_rows) }) as StoredChange,
  );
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
