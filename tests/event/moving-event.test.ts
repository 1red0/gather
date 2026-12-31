/** The question asked before a new wedding date is saved, and the order of the places. */
import { describe, expect, it } from "vitest";

import { type EventForm, invitationPreview, isAfterParty, type SlotForm } from "@/features/event/model/event-form";
import { isMoved, moveOffer, withCeremoniesMoved } from "@/features/event/model/moving-event";
import { todayIso } from "@/shared/client/format";
import { addDays } from "@/shared/domain/dates";
import { inDayOrder } from "@/shared/domain/day-order";
import type { PlannerData } from "@/shared/domain/records";

import { aGuest } from "../support/records";

const [OLD, NEW] = [addDays(todayIso(), 200), addDays(todayIso(), 230)];
const EMPTY: SlotForm = { date: "", time: "", venue_id: "" };
const form = (slots: Partial<EventForm> = {}): EventForm => ({
  restaurant: { ...EMPTY, date: OLD },
  church: EMPTY,
  city_hall: EMPTY,
  ...slots,
});
const party = { ...EMPTY, date: NEW };
const NOTHING: PlannerData = {
  guests: [],
  tables: [],
  venues: [],
  attires: [],
  decorations: [],
  entertainments: [],
  "photo-videos": [],
  "other-expenses": [],
  tasks: [],
};

describe("the question before a new date is saved", () => {
  it("is asked only about what depends on the date", () => {
    expect(isMoved(form(), form({ restaurant: party }))).toBe(true);
    expect(isMoved(form({ restaurant: EMPTY }), form({ restaurant: party }))).toBe(false);
    expect(moveOffer(form(), form({ restaurant: party }), NOTHING)).toBeNull();
    const plan = {
      ...NOTHING,
      guests: [aGuest({ rsvp_status: "yes" }), aGuest({ id: 2 })],
      tasks: [{ id: 1, title: "Call", due_date: OLD, due_time: null, assignee: null, done: false, notes: null }],
    };
    expect(moveOffer(form(), form({ restaurant: party }), plan)).toMatchObject({ days: 30, dueDates: 1, answers: 1 });
  });

  it("offers to move the ceremonies still ahead that nobody moved by hand", () => {
    const church = { ...EMPTY, date: addDays(OLD, -1) };
    const before = form({ church, city_hall: { ...EMPTY, date: addDays(todayIso(), -3) } });
    const typed = { ...before, restaurant: party };
    const offer = moveOffer(before, typed, NOTHING);
    expect(offer?.ceremonies).toEqual([{ kind: "church", date: addDays(NEW, -1) }]);
    if (!offer) return;
    expect(withCeremoniesMoved(typed, offer, ["church"]).church.date).toBe(addDays(NEW, -1));
    expect(withCeremoniesMoved(typed, offer, [])).toEqual(typed);
    expect(moveOffer(before, { ...typed, church: { ...EMPTY, date: NEW } }, NOTHING)).toBeNull();
  });
});

describe("the order of the places", () => {
  it("asks about a ceremony after the party, and previews it there", () => {
    const evening = form({
      restaurant: { ...EMPTY, date: OLD, time: "17:00" },
      church: { ...EMPTY, time: "18:00" },
      city_hall: { ...EMPTY, time: "11:00" },
    });
    expect([isAfterParty("church", evening), isAfterParty("city_hall", evening)]).toEqual([true, false]);
    expect(isAfterParty("restaurant", evening)).toBe(false);
    expect(isAfterParty("church", form({ church: { ...EMPTY, date: NEW } }))).toBe(true);
    expect(invitationPreview(evening, []).map(({ kind }) => kind)).toEqual(["city_hall", "restaurant", "church"]);
  });

  it("stays the usual one on a day where an hour is missing", () => {
    const places = [
      { kind: 1, date: OLD, time: "18:00" },
      { kind: 2, date: OLD, time: null },
      { kind: 3, date: null, time: "10:00" },
    ];
    expect(inDayOrder(places)).toEqual(places);
  });
});
