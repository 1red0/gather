/** The demo wedding's own settings: when and where, the budget, the invitation and its look. */
import type { ApiRecord } from "@/shared/client/api";
import { plainText } from "@/shared/client/format";
import { itemAt } from "@/shared/item-at";

import { CHOICES } from "./demo-lists";
import { change, find, type DemoStore, type Values } from "./store";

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
