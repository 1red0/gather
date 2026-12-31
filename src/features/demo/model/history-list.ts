/** The demo's history, narrowed as the real one is (src/server/audit/history.ts). */
import { HISTORY_ABOUT, type HistoryAbout, historyFilterSchema, RSVP_ACTOR } from "@/shared/domain/history";
import { matchesSearch } from "@/shared/domain/search";

import { type Change, type DemoStore, readableHistory } from "./store";

const isAbout = ({ entity, actor }: Change, about: HistoryAbout): boolean =>
  (HISTORY_ABOUT[about] as readonly string[]).includes(entity) &&
  (entity !== "guests" || (actor === RSVP_ACTOR) === (about === "answers"));

const rowsOf = ({ before, after }: Change) => [...before, ...after];

const touches = (change: Change, guest: number) =>
  rowsOf(change).some(({ table, id }) => table === "guests" && id === guest);

const names = (change: Change, words: string) =>
  [change.summary, ...rowsOf(change).map(({ row }) => (typeof row?.name === "string" ? row.name : ""))].some((text) =>
    matchesSearch(text, words),
  );

export function listHistory(store: DemoStore, query: URLSearchParams) {
  const { q, actor, about, guest } = historyFilterSchema.parse(Object.fromEntries(query));
  const isAskedFor = (change: Change): boolean =>
    (!actor || change.actor === actor) &&
    (!about || isAbout(change, about)) &&
    (!guest || touches(change, guest)) &&
    (!q || names(change, q));
  return readableHistory(store.history.filter(isAskedFor));
}

export const listActors = ({ history }: DemoStore): string[] =>
  [...new Set(history.map(({ actor }) => actor))].sort((left, right) => left.localeCompare(right));
