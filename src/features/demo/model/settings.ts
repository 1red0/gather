/** The demo wedding's own settings: when and where, the budget, the invitation and its look. */
import type { ApiRecord } from "@/shared/client/api";
import { plainText } from "@/shared/client/format";
import { daysBetween } from "@/shared/domain/dates";
import { PAID_TABLES } from "@/shared/domain/enums";
import { FIRST_STEPS, type FirstSteps } from "@/shared/domain/first-steps";
import { datesAhead, isAskedAgain, movedDates } from "@/shared/domain/moving";
import { itemAt } from "@/shared/item-at";

import { dayFromNow } from "./dates";
import { CHOICES } from "./demo-lists";
import { change, find, get, type DemoStore, type Ref, type Values } from "./store";

type EventVenueIds = Record<"venue_id" | "church_venue_id" | "city_hall_venue_id", number | null>;

const settings = ({ rows }: DemoStore) => itemAt(rows.event_details, 0);

const setSettings = (store: DemoStore, summary: string, values: Values) =>
  change(store, {
    action: "update",
    summary,
    refs: [["event_details", 1]],
    work: () => Object.assign(settings(store), values),
  });

function place(store: DemoStore, id: number | null) {
  const venue = find(store, "venues", id);
  return {
    venue_id: venue?.id ?? null,
    location_name: venue?.name ?? null,
    location_address: venue?.address ?? null,
    location_url: venue?.map_url ?? null,
  };
}

export function event(store: DemoStore) {
  const saved = settings(store) as ApiRecord & EventVenueIds;
  return {
    event_date: saved.event_date,
    event_time: saved.event_time,
    ...place(store, saved.venue_id),
    church: { date: saved.church_date, time: saved.church_time, ...place(store, saved.church_venue_id) },
    city_hall: { date: saved.city_hall_date, time: saved.city_hall_time, ...place(store, saved.city_hall_venue_id) },
  };
}

export function saveEvent(store: DemoStore, body: Values) {
  setSettings(store, "Edited the event details", body);
  return event(store);
}

type DatedRow = ApiRecord & Parameters<typeof datesAhead>[0];

/** The rows with a date still ahead, in every list that has them. */
function rowsAhead({ rows }: DemoStore, today: string): Ref[] {
  return (["tasks", ...PAID_TABLES] as const).flatMap((table) =>
    rows[table].filter((row) => datesAhead(row as DatedRow, today) > 0).map(({ id }): Ref => [table, id]),
  );
}

const ASKED_AGAIN = {
  rsvp_status: "pending",
  rsvp_responded_at: null,
  rsvp_by_link: false,
  church_answer: null,
  city_hall_answer: null,
};

/** The wedding on another date, with what the visitor ticked to go along. */
export function moveEvent(store: DemoStore, { move_due_dates, ask_again, ...body }: Values) {
  const [before, now, today] = [plainText(settings(store).event_date), plainText(body.event_date), dayFromNow(0)];
  const days = daysBetween(before, now);
  const dates = move_due_dates ? rowsAhead(store, today) : [];
  const guests = ask_again ? store.rows.guests.filter(isAskedAgain) : [];
  const change_id = change(store, {
    action: "update",
    summary: `Moved the wedding from ${before} to ${now}`,
    refs: [["event_details", 1], ...dates, ...guests.map(({ id }): Ref => ["guests", id])],
    work: () => {
      Object.assign(settings(store), body);
      for (const [table, id] of dates) {
        const row = get(store, table, id);
        Object.assign(row, movedDates(row as DatedRow, days, today));
      }
      for (const guest of guests) Object.assign(guest, ASKED_AGAIN);
    },
  });
  return { event: event(store), change_id };
}

/** Everything a new wedding starts with is done in the demo's. */
export const firstSteps = (store: DemoStore): FirstSteps => ({
  done: [...FIRST_STEPS],
  hidden: Boolean(settings(store).first_steps_hidden),
});

export function hideFirstSteps(store: DemoStore, { hidden }: Values) {
  const summary = hidden ? "Hid the first steps" : "Showed the first steps";
  return { hidden, change_id: setSettings(store, summary, { first_steps_hidden: hidden }) };
}

export const budget = (store: DemoStore) => ({
  amount: settings(store).budget_amount,
  currency: settings(store).budget_currency ?? "RON",
});

export function saveBudget(store: DemoStore, body: Values) {
  const { amount, currency } = body;
  const summary =
    amount === null
      ? "Removed the wedding budget"
      : `Set the wedding budget to ${plainText(amount)} ${plainText(currency)}`;
  const change_id = setSettings(store, summary, {
    budget_amount: amount,
    budget_currency: amount === null ? null : currency,
  });
  return { ...body, change_id };
}

export function invitation(store: DemoStore) {
  const saved = settings(store);
  return {
    design: saved.invitation_design,
    names: saved.invitation_names,
    message: saved.invitation_message,
    phone: saved.questions_phone,
    suggested_names: null,
    event_date: saved.event_date,
  };
}

export function saveInvitation(store: DemoStore, body: Values) {
  const change_id = setSettings(store, "Changed the guests' invitation", {
    invitation_design: body.design,
    invitation_names: body.names,
    invitation_message: body.message,
  });
  return { ...body, change_id };
}

export function saveQuestionsPhone(store: DemoStore, body: Values) {
  const change_id = setSettings(store, "Changed the phone for guests' questions", { questions_phone: body.phone });
  return { ...body, change_id };
}

/** All that makes the app look like the wedding's. */
export function appearance(store: DemoStore) {
  const { palette, look, lettering, material } = settings(store);
  return { palette, look, lettering, material };
}

/** One of the settings that are a single word: colours, look, lettering, material. */
export const choice = (store: DemoStore, name: string) => ({ [name]: settings(store)[name] });

export const saveChoice = (store: DemoStore, name: string, body: Values) => ({
  ...body,
  change_id: setSettings(store, `${CHOICES[name]} ${plainText(body[name])}`, body),
});
