import { describe, expect, it } from "vitest";

import { bodyOf, firstMissing, mayPart, startingAnswers, whatFollows } from "@/features/rsvp/model/rsvp-answers";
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
const place = (kind: "city_hall" | "church" | "restaurant") => ({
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
    expect(answers).toMatchObject({ comes: "", party: "", coming: [1, 2], bringsChildren: "yes", bringsPlusOne: "" });
    expect(answers.childMenus).toEqual(["vegetarian", "child"]);
  });

  it("opens with the last answer, its missing parts as a no", () => {
    const guests = [guest(1, { rsvp_status: "yes" }), guest(2, { rsvp_status: "no" })];
    const answers = startingAnswers(link({ answered: true, guests, plus_one_allowed: true }));
    expect(answers).toMatchObject({
      comes: "yes",
      party: "yes",
      coming: [1],
      bringsChildren: "no",
      bringsPlusOne: "no",
    });
  });

  it("offers a plus-one only to whoever comes alone", () => {
    const invited = link({ plus_one_allowed: true });
    const both = { ...startingAnswers(invited), comes: "yes" as const };
    expect(whatFollows(invited, both)).toMatchObject({ askWho: true, offerPlusOne: false });
    expect(whatFollows(invited, { ...both, coming: [2] })).toMatchObject({ who: [2], offerPlusOne: true });
  });

  it("asks for what is missing, from the top, until it can be sent", () => {
    const invited = link({
      plus_one_allowed: true,
      places: [place("city_hall"), place("church"), place("restaurant")],
    });
    const answers = startingAnswers(invited);
    expect(firstMissing(invited, answers)).toBe("comes");
    Object.assign(answers, { comes: "yes", coming: [] });
    expect(firstMissing(invited, answers)).toBe("answer-city_hall");
    answers.ceremonies = { city_hall: "yes" };
    expect(firstMissing(invited, answers)).toBe("answer-church");
    answers.ceremonies = { city_hall: "no", church: "yes" };
    expect(firstMissing(invited, answers)).toBe("answer-restaurant");
    answers.party = "yes";
    expect(firstMissing(invited, answers)).toBe("coming");
    answers.coming = [1];
    expect(firstMissing(invited, answers)).toBe("plus_one");
    answers.bringsPlusOne = "yes";
    expect(firstMissing(invited, answers)).toBe("plus_one_name");
    answers.plusOneName = "Ana";
    expect(firstMissing(invited, answers)).toBe("children");
    answers.bringsChildren = "no";
    expect(firstMissing(invited, answers)).toBeNull();
  });

  it("takes one no for every place, whatever was answered before", () => {
    const invited = link({ plus_one_allowed: true, places: [place("church"), place("restaurant")] });
    const answers = {
      ...startingAnswers(invited),
      comes: "no" as const,
      party: "yes" as const,
      ceremonies: { church: "yes" as const },
      bringsChildren: "yes" as const,
      childMenus: ["child" as const],
    };
    expect(firstMissing(invited, answers)).toBeNull();
    expect(bodyOf(invited, answers)).toEqual({
      status: "no",
      coming: [],
      menus: {},
      diets: {},
      ceremonies: { church: "no" },
      message: null,
      children_menus: [],
      plus_one: null,
    });
  });

  it("sends what those who come to the party can't eat, and nothing about whoever only comes to a ceremony", () => {
    const invited = link({
      guests: [guest(1, { diet: "nuci" }), guest(2)],
      places: [place("church"), place("restaurant")],
      plus_one_allowed: true,
    });
    const answers = {
      ...startingAnswers(invited),
      comes: "yes" as const,
      party: "yes" as const,
      ceremonies: { church: "yes" as const },
      coming: [1],
      bringsPlusOne: "yes" as const,
      plusOneName: "Dan",
      plusOneDiet: "fără gluten",
      bringsChildren: "no" as const,
    };
    expect(bodyOf(invited, answers)).toMatchObject({ diets: { 1: "nuci" }, plus_one: { diet: "fără gluten" } });
    const atChurch = bodyOf(invited, { ...answers, party: "no" });
    expect(atChurch?.diets).toEqual({});
    expect(atChurch?.plus_one).not.toHaveProperty("diet");
  });

  it("asks again about each place when someone who said no comes after all", () => {
    const guests = [guest(1, { rsvp_status: "no", coming: false })];
    const invited = link({ answered: true, guests, places: [place("church"), place("restaurant")] });
    const answers = startingAnswers({ ...invited, ceremony_answers: { church: "no" } });
    expect(answers).toMatchObject({ comes: "no", party: "", ceremonies: {} });
    expect(firstMissing(invited, { ...answers, comes: "yes" })).toBe("answer-church");
  });

  it("knows when several people may go to different places", () => {
    const invited = link({ places: [place("church"), place("restaurant")] });
    const both = { ...startingAnswers(invited), comes: "yes" as const, party: "yes" as const };
    expect(mayPart(invited, { ...both, ceremonies: { church: "yes" } })).toBe(true);
    expect(mayPart(invited, { ...both, ceremonies: { church: "no" } })).toBe(false);
    expect(mayPart(invited, { ...both, ceremonies: { church: "yes" }, coming: [1] })).toBe(false);
  });

  it("sends the couple and godparents as coming everywhere, with only their own menus asked", () => {
    const invited = link({
      guests: [guest(1, { always_attending: true }), guest(2)],
      places: [place("church"), place("restaurant")],
    });
    const body = bodyOf(invited, {
      ...startingAnswers(invited),
      bringsChildren: "no",
      message: "  Hello ",
    });
    expect(body).toMatchObject({ status: "yes", coming: [1, 2], ceremonies: { church: "yes" }, message: "Hello" });
    expect(body).not.toHaveProperty("plus_one");
  });

  it("sends nothing before it is answered", () => {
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
