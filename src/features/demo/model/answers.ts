/** Which function of the demo answers which request of the planner's API. */
import type { ExchangeRate } from "@/shared/domain/currency";
import { t } from "@/shared/i18n";

import { DEMO_RATE } from "./blank-rows";
import { setCeremony } from "./ceremonies";
import { dayFromNow } from "./dates";
import { CHOICES, LISTS, listNamed, type DemoList } from "./demo-lists";
import { importGuests } from "./guest-import";
import { addGuest, deleteGuest, editGuest, pairGuests, setRsvp, swapSeats, unpairGuests } from "./guests";
import { listActors, listHistory } from "./history-list";
import { changePicked, deletePicked } from "./picked-guests";
import { addTasks, deleteRow, saveRow } from "./plain-rows";
import { addFeature, deleteFeature, editFeature, placeTables, room, saveRoom } from "./room";
import {
  appearance,
  budget,
  choice,
  event,
  firstSteps,
  hideFirstSteps,
  invitation,
  moveEvent,
  saveBudget,
  saveChoice,
  saveEvent,
  saveInvitation,
  saveQuestionsPhone,
} from "./settings";
import { get, undo, type DemoStore, type Values } from "./store";
import { addTables, allTables, copyTable, deleteTable, saveTable } from "./tables";

/** The address without /api/v1, split: /guests/12/partner is list "guests", key "12", part "partner". */
interface Request {
  method: string;
  list: string;
  key: string | undefined;
  part: string | undefined;
  /** What follows the ? in the address. */
  query: URLSearchParams;
  /** What the screen sent. */
  body: Values;
}
type Answer = (store: DemoStore, request: Request) => unknown;

const listed = (store: DemoStore, name: string, { table }: DemoList) =>
  name === "tables" ? allTables(store) : store.rows[table];

/** Every list but the wedding day's, which has a page of its own. */
const overview: Answer = (store) => {
  const { "day-moments": _own, ...lists } = LISTS;
  return Object.fromEntries(Object.entries(lists).map(([name, list]) => [name, listed(store, name, list)]));
};

const saveEventOrCeremony: Answer = (store, { key, body }) =>
  key === "ceremony-guests" ? setCeremony(store, body) : saveEvent(store, body);

const saveInvitationOrPhone: Answer = (store, { key, body }) =>
  key === "contact" ? saveQuestionsPhone(store, body) : saveInvitation(store, body);

const saveRoomOrTables: Answer = (store, { key, body }) =>
  key === "tables" ? placeTables(store, body) : saveRoom(store, body);

/** The parts of the API that aren't lists of rows, by method and first part of the address. */
const PAGES: Record<string, Answer> = {
  "GET overview": overview,
  "GET exchange-rate": () => ({ rate: DEMO_RATE, date: dayFromNow(0), source: "Demo" }) satisfies ExchangeRate,
  "GET history": (store, { key, query }) => (key === "people" ? listActors(store) : listHistory(store, query)),
  "POST history": (store, { key }) => undo(store, Number(key)),
  "GET appearance": appearance,
  "GET event": event,
  "POST event": (store, { body }) => moveEvent(store, body),
  "PATCH event": saveEventOrCeremony,
  "PUT event": saveEventOrCeremony,
  "GET first-steps": firstSteps,
  "PUT first-steps": (store, { body }) => hideFirstSteps(store, body),
  "GET budget": budget,
  "PUT budget": (store, { body }) => saveBudget(store, body),
  "GET invitation": invitation,
  "PUT invitation": saveInvitationOrPhone,
  "GET room": room,
  "PUT room": saveRoomOrTables,
  "POST room": (store, { body }) => addFeature(store, body),
  "PATCH room": (store, { part, body }) => editFeature(store, Number(part), body),
  "DELETE room": (store, { part }) => deleteFeature(store, Number(part)),
};

/** What can be asked about one guest, besides the guest: /guests/12/rsvp. */
const GUEST_PARTS: Record<string, Answer> = {
  rsvp: (store, { key, body }) => setRsvp(store, Number(key), body),
  partner: (store, { method, key, body }) =>
    method === "DELETE" ? unpairGuests(store, Number(key)) : pairGuests(store, Number(key), body),
  "swap-seats": (store, { key, body }) => swapSeats(store, Number(key), Number(body.other_guest_id)),
  "rsvp-link": () => {
    throw new Error(t("The demo has no links to send. In a wedding of your own, each guest gets one."));
  },
};

/** And about one table: /tables/3/copy. */
const TABLE_PARTS: Record<string, Answer> = {
  copy: (store, { key, body }) => copyTable(store, Number(key), body),
};

const PARTS: Partial<Record<string, Record<string, Answer>>> = { guests: GUEST_PARTS, tables: TABLE_PARTS };

/** What is done to several guests, tasks or tables at once. */
const SEVERAL: Partial<Record<string, Answer>> = {
  "POST guests/import": (store, { body }) => importGuests(store, body),
  "PATCH guests/picked": (store, { body }) => changePicked(store, body),
  "DELETE guests/picked": (store, { body }) => deletePicked(store, body),
  "POST tasks/many": (store, { body }) => addTasks(store, body),
  "POST tables/several": (store, { body }) => addTables(store, body),
};

interface ListActions {
  add: (store: DemoStore, body: Values) => unknown;
  edit: (store: DemoStore, id: number, body: Values) => unknown;
  remove: (store: DemoStore, id: number, query: URLSearchParams) => unknown;
}

const plainActions = (list: DemoList): ListActions => ({
  add: (store, body) => saveRow(store, list, null, body),
  edit: (store, id, body) => saveRow(store, list, id, body),
  remove: (store, id) => deleteRow(store, list, id),
});

/** The lists with rules of their own. */
const RULED_LISTS: Partial<Record<string, ListActions>> = {
  guests: { add: addGuest, edit: editGuest, remove: deleteGuest },
  tables: { add: (store, body) => saveTable(store, null, body), edit: saveTable, remove: deleteTable },
};

function answerList(store: DemoStore, list: DemoList, { method, list: name, key, query, body }: Request): unknown {
  if (method === "GET") return key ? get(store, list.table, Number(key)) : listed(store, name, list);
  const actions = RULED_LISTS[name] ?? plainActions(list);
  if (method === "POST") return actions.add(store, body);
  if (method === "DELETE") return actions.remove(store, Number(key), query);
  return actions.edit(store, Number(key), body);
}

const answerChoice: Answer = (store, { method, list, body }) =>
  method === "GET" ? choice(store, list) : saveChoice(store, list, body);

function answerFor({ method, list, key, part }: Request): Answer | undefined {
  const page = `${method} ${list}`;
  if (page in PAGES) return PAGES[page];
  if (list in CHOICES) return answerChoice;
  const several = SEVERAL[`${method} ${list}/${key}`];
  if (several) return several;
  if (part) return PARTS[list]?.[part];
  const plain = listNamed(list);
  return plain && ((store, request) => answerList(store, plain, request));
}

/** Whatever isn't here says that it needs a wedding of one's own. */
export function answer(store: DemoStore, request: Request): unknown {
  const answering = answerFor(request);
  if (!answering) throw new Error(t("This works in a wedding of your own. Make an account to try it."));
  return answering(store, request);
}
