import { describe, expect, it } from "vitest";

import type { RsvpLink } from "@/features/rsvp/model/rsvp-link";
import { phaseOf, stillToCome } from "@/features/rsvp/model/wedding-day";
import { EMPTY_EVENT, type InvitationPlace } from "@/shared/client/event-details";
import { guestLang } from "@/shared/i18n/guest-lang";

const link = (event_date: string | null, places?: Array<Partial<InvitationPlace>>): RsvpLink => ({
  guests: [],
  responded_at: null,
  answered: true,
  change_deadline: null,
  can_change: false,
  palette: "green",
  event: { ...EMPTY_EVENT, event_date },
  ...(places && {
    places: places.map((place) => ({
      kind: "restaurant",
      date: event_date,
      time: null,
      location_name: null,
      location_address: null,
      location_url: null,
      ...place,
    })),
  }),
});

describe("what a link says by the day", () => {
  it("counts the days of all the places on it", () => {
    const wedding = link("2027-07-18", [{ kind: "city_hall", date: "2027-07-16" }, {}]);
    expect(phaseOf(wedding, "2027-07-15")).toBe("before");
    expect(phaseOf(wedding, "2027-07-16")).toBe("today");
    expect(phaseOf(wedding, "2027-07-17")).toBe("before");
    expect(phaseOf(wedding, "2027-07-18")).toBe("today");
    expect(phaseOf(wedding, "2027-07-19")).toBe("after");
    expect(phaseOf(link(null), "2027-07-19")).toBe("before");
  });

  it("knows what the couple still has to say", () => {
    expect(stillToCome(link(null, [{}]))).toBe("both");
    expect(stillToCome(link("2027-07-18", [{}]))).toBe("place");
    expect(stillToCome(link(null, [{ location_name: "Hall" }]))).toBe("date");
    expect(stillToCome(link("2027-07-18", [{ location_name: "Hall" }]))).toBeNull();
    // A sample has no places.
    expect(stillToCome(link(null))).toBeNull();
  });
});

describe("the language a guest's page opens in", () => {
  const english = { asked: null, languages: ["en-GB"], timeZone: "Europe/London" };
  it.each([
    [english, "en"],
    [{ ...english, languages: ["de-DE"] }, "en"],
    [{ ...english, languages: ["en-GB", "ro-RO"] }, "ro"],
    [{ ...english, timeZone: "Europe/Bucharest" }, "ro"],
    [{ ...english, asked: "ro" }, "ro"],
    [{ ...english, timeZone: "Europe/Bucharest", asked: "en" }, "en"],
    [{ ...english, asked: "xx" }, "en"],
  ])("%o opens in %s", (visitor, lang) => expect(guestLang(visitor)).toBe(lang));
});
