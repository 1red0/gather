/** The event page: what is typed for each place, its invitation preview, and the guests of a ceremony. */
import { describe, expect, it } from "vitest";

import {
  attending,
  countAnswers,
  idsKey,
  inListOrder,
  isInGroup,
  isTicked,
  toggleWithPartner,
  withAll,
  withCeremonySaved,
} from "@/features/event/model/ceremony-guests";
import {
  type EventForm,
  invitationPreview,
  type Slot,
  type SlotForm,
  toPayload,
  venuesFor,
} from "@/features/event/model/event-form";
import { everyoneComes } from "@/features/guests/model/pairs";
import { aGuest, aVenue } from "../support/records";

const EMPTY: SlotForm = { date: "", time: "", venue_id: "" };
const form = (slots: Partial<EventForm> = {}): EventForm => ({
  restaurant: EMPTY,
  church: EMPTY,
  city_hall: EMPTY,
  ...slots,
});

const VENUES = [
  aVenue({ id: 1, name: "Lac", venue_type: "restaurant", address: "Str. Lacului 1" }),
  aVenue({ id: 2, name: "Sf. Ana", venue_type: "church" }),
];

describe("the event form", () => {
  it("sends what was left empty as nothing", () => {
    const sent = toPayload(form({ restaurant: { date: "2027-06-12", time: "", venue_id: "1" } }));
    expect(sent).toMatchObject({ event_date: "2027-06-12", event_time: null, venue_id: 1, church_venue_id: null });
  });

  it("offers a ceremony its own venues and the restaurants, and the party only restaurants", () => {
    const ids = (slot: Slot) => {
      const { own, restaurants } = venuesFor(slot, VENUES);
      return [own, restaurants].map((venues) => venues.map((venue) => venue.id));
    };
    expect(ids("church")).toEqual([[2], [1]]);
    expect(ids("city_hall")).toEqual([[], [1]]);
    expect(ids("restaurant")).toEqual([[1], []]);
  });

  it("previews the party always, the ceremonies once something is typed, on the party's date unless they have one", () => {
    const party = { date: "2027-06-12", time: "19:00", venue_id: "1" };
    expect(invitationPreview(form({ restaurant: party }), VENUES).map((place) => place.kind)).toEqual(["restaurant"]);
    const [church] = invitationPreview(form({ restaurant: party, church: { ...EMPTY, time: "15:00" } }), VENUES);
    expect(church).toMatchObject({ kind: "church", date: "2027-06-12", time: "15:00", location_name: null });
  });
});

describe("the guests of a ceremony", () => {
  const ana = aGuest({ id: 1, name: "Ana", partner_id: 2, attends_church: true, church_answer: "yes" });
  const barbu = aGuest({ id: 2, name: "Barbu", partner_id: 1, attends_church: true, church_answer: "no" });
  const dan = aGuest({ id: 3, name: "Dan" });
  const nasa = aGuest({ id: 4, name: "Zina", guest_type: "godparent" });
  const guests = [dan, barbu, nasa, ana];

  it("ticks and unticks a guest with their plus-one", () => {
    const both = toggleWithPartner(new Set([3]), ana, guests);
    expect(idsKey(both)).toBe("1,2,3");
    expect(idsKey(toggleWithPartner(both, barbu, guests))).toBe("3");
  });

  it("always has the godparents, who come first in the list", () => {
    expect(isTicked(nasa, new Set())).toBe(true);
    expect(isTicked(dan, new Set())).toBe(false);
    expect(inListOrder(guests).map((guest) => guest.name)).toEqual(["Zina", "Ana", "Barbu", "Dan"]);
  });

  it("counts the answers of those ticked", () => {
    expect(idsKey(attending(guests, "church"))).toBe("1,2");
    expect(countAnswers(guests, "church")).toEqual({ yes: "1", no: 1 });
    // The godparents come without answering, as on the dashboard.
    const invited = [{ ...nasa, attends_church: true }, ana, { ...barbu, children_count: 2 }];
    expect(countAnswers(invited, "church")).toEqual({ yes: "2", no: 3 });
  });

  it("drops the answer of a guest who was unticked", () => {
    const after = withCeremonySaved(guests, "church", [ana]);
    expect(after.find((guest) => guest.id === 1)).toEqual(ana);
    expect(after.find((guest) => guest.id === 2)).toMatchObject({ attends_church: false, church_answer: null });
  });

  it("ticks and unticks everyone shown, with whoever comes along with them", () => {
    const family = aGuest({ id: 5, name: "Eva", guest_type: "family", guest_side: "groom" });
    const all = [...guests, family];
    expect(all.filter((guest) => isInGroup(guest, "guest_type:family"))).toEqual([family]);
    expect(all.filter((guest) => isInGroup(guest, "guest_side:groom"))).toEqual([family]);
    expect(all.filter((guest) => isInGroup(guest, ""))).toEqual(all);
    const ticked = withAll(new Set([3]), [ana, family], true, all);
    expect([...ticked].sort()).toEqual([1, 2, 3, 5]);
    expect([...withAll(ticked, [ana], false, all)].sort()).toEqual([3, 5]);
  });

  it("knows when everyone comes, for the next guest added", () => {
    expect(everyoneComes([ana, barbu, nasa], "attends_church")).toBe(true);
    expect(everyoneComes(guests, "attends_church")).toBe(false);
    expect(everyoneComes([nasa], "attends_church")).toBe(false);
  });
});
