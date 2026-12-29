import { describe, expect, it } from "vitest";

import { bodyOf, isComplete, startingAnswers, whatFollows } from "@/features/rsvp/model/rsvp-answers";
import { sentAnswer, type RsvpLink } from "@/features/rsvp/model/rsvp-link";

const guest = (id: number, more: Partial<RsvpLink["guests"][number]> = {}): RsvpLink["guests"][number] => ({
  id,
  name: `Guest ${id}`,
  menu_type: "standard",
  rsvp_status: "pending",
  always_attending: false,
  ...more,
});
const link = (more: Partial<RsvpLink> = {}): RsvpLink => ({
  guests: [guest(1), guest(2)],
  responded_at: null,
  answered: false,
  change_deadline: null,
  can_change: true,
  palette: "green",
  ...more,
});
const place = (kind: "church" | "restaurant") => ({
  kind,
  date: null,
  time: null,
  location_name: null,
  location_address: null,
  location_url: null,
});

describe("the form a guest fills in", () => {
  it("opens empty, with everyone ticked and the children the couple entered", () => {
    const answers = startingAnswers(link({ children_count: 2, children_menus: ["vegetarian"] }));
    expect(answers).toMatchObject({ party: "", coming: [1, 2], bringsChildren: "yes", bringsPlusOne: "" });
    expect(answers.childMenus).toEqual(["vegetarian", "child"]);
  });

  it("opens with the last answer, its missing parts as a no", () => {
    const guests = [guest(1, { rsvp_status: "yes" }), guest(2, { rsvp_status: "no" })];
    const answers = startingAnswers(link({ answered: true, guests, plus_one_allowed: true }));
    expect(answers).toMatchObject({ party: "yes", coming: [1], bringsChildren: "no", bringsPlusOne: "no" });
  });

  it("offers a plus-one only to whoever comes alone", () => {
    const invited = link({ plus_one_allowed: true });
    const both = { ...startingAnswers(invited), party: "yes" as const };
    expect(whatFollows(invited, both)).toMatchObject({ askWho: true, offerPlusOne: false });
    expect(whatFollows(invited, { ...both, coming: [2] })).toMatchObject({ who: [2], offerPlusOne: true });
  });

  it("can be sent only once everything it asks is answered", () => {
    const invited = link({ plus_one_allowed: true, places: [place("church"), place("restaurant")] });
    const party = { ...startingAnswers(invited), party: "yes" as const, bringsChildren: "no" as const };
    expect(isComplete(invited, party)).toBe(false);
    const places = { ...party, ceremonies: { church: "no" as const } };
    expect(isComplete(invited, places)).toBe(true);
    expect(isComplete(invited, { ...places, coming: [] })).toBe(false);
    const alone = { ...places, coming: [1], bringsPlusOne: "yes" as const, plusOneName: "Ana" };
    expect(isComplete(invited, alone)).toBe(false);
    expect(isComplete(invited, { ...alone, plusOneName: "Ana Pop" })).toBe(true);
    expect(isComplete(invited, { ...alone, party: "no", ceremonies: { church: "no" } })).toBe(true);
  });

  it("sends a plain no everywhere when nobody comes", () => {
    const invited = link({ plus_one_allowed: true, places: [place("church"), place("restaurant")] });
    const answers = {
      ...startingAnswers(invited),
      party: "yes" as const,
      ceremonies: { church: "yes" as const },
      coming: [],
      bringsChildren: "yes" as const,
      childMenus: ["child" as const],
    };
    expect(bodyOf(invited, answers)).toEqual({
      status: "no",
      coming: [],
      menus: {},
      ceremonies: { church: "no" },
      message: null,
      children_menus: [],
      plus_one: null,
    });
  });

  it("sends the couple and godparents as coming everywhere, with only their own menus asked", () => {
    const invited = link({
      guests: [guest(1, { always_attending: true }), guest(2)],
      places: [place("church"), place("restaurant")],
    });
    const body = bodyOf(invited, { ...startingAnswers(invited), message: "  Hello " });
    expect(body).toMatchObject({ status: "yes", coming: [1, 2], ceremonies: { church: "yes" }, message: "Hello" });
    expect(body).not.toHaveProperty("plus_one");
  });

  it("sends nothing before the party is answered", () => {
    expect(bodyOf(link(), startingAnswers(link()))).toBeNull();
  });
});

it("tells who comes only to a ceremony from who comes to the party", () => {
  const sent = sentAnswer(
    link({
      answered: true,
      guests: [guest(1, { rsvp_status: "no", coming: true }), guest(2, { rsvp_status: "no", coming: false })],
      places: [place("church"), place("restaurant")],
      ceremony_answers: { church: "yes" },
    }),
  );
  expect(sent).toMatchObject({ toParty: false, anywhere: true });
  expect(sent.people.map((person) => person.id)).toEqual([1]);
  expect(sent.declined.map((person) => person.id)).toEqual([2]);
});
