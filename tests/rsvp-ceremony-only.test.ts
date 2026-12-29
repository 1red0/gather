/**
 * Guests who come to a ceremony only can still bring a plus-one and
 * children, who go wherever their guest said yes; menus are only asked for
 * the restaurant. The head count per place counts children too.
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { ApiRecord } from "@/lib/client/api";
import { placeHeadcounts } from "@/lib/client/seating";

import { call as callRoute, cookieJar, signIn, type Routes } from "./helpers";

let routes: Record<string, Routes>;

beforeAll(async () => {
  routes = {
    guests: await import("@/app/api/v1/guests/route"),
    guest: await import("@/app/api/v1/guests/[id]/route"),
    rsvpLink: await import("@/app/api/v1/guests/[id]/rsvp-link/route"),
    event: await import("@/app/api/v1/event/route"),
    publicRsvp: await import("@/app/api/rsvp/[token]/route"),
    venues: await import("@/app/api/v1/venues/route"),
    history: await import("@/app/api/v1/history/route"),
  } as Record<string, Routes>;
});

beforeEach(signIn);

const call = (route: string, method: keyof Routes, options?: Parameters<typeof callRoute>[2]) =>
  callRoute(routes[route], method, options);
type Rec = Record<string, unknown> & { id: number };

async function addGuest(body: Record<string, unknown>): Promise<Rec> {
  const result = await call("guests", "POST", {
    body: { guest_side: "bride", guest_type: "friend", menu_type: "standard", ...body },
  });
  expect(result.status, JSON.stringify(result.body)).toBe(200);
  return result.body;
}
const getGuest = async (id: number) => (await call("guest", "GET", { params: { id: String(id) } })).body as Rec;
const allGuests = async () => (await call("guests", "GET", { query: "limit=1000" })).body as Rec[];
const lastSummary = async () =>
  ((await call("history", "GET", { query: "limit=1" })).body as Array<{ summary: string }>)[0].summary;

async function setUp() {
  const restaurant = (await call("venues", "POST", { body: { name: "Grand Ballroom" } })).body as Rec;
  const church = (await call("venues", "POST", { body: { name: "St. Nicholas", venue_type: "church" } })).body as Rec;
  const result = await call("event", "PUT", {
    body: {
      event_date: "2027-09-11",
      event_time: "17:00",
      venue_id: restaurant.id,
      church_venue_id: church.id,
      church_time: "14:00",
    },
  });
  expect(result.status, JSON.stringify(result.body)).toBe(200);
}

async function answer(guestId: number, body: Record<string, unknown>) {
  const { token } = (await call("rsvpLink", "POST", { params: { id: String(guestId) } })).body as { token: string };
  const jar = new Map(cookieJar);
  cookieJar.clear();
  const result = await call("publicRsvp", "POST", { params: { token }, body: { menus: {}, ...body } });
  for (const [key, value] of jar) cookieJar.set(key, value);
  return result;
}

describe("coming to the ceremony only", () => {
  it("keeps the plus-one and children, who come to the church with their guest", async () => {
    await setUp();
    const mara = await addGuest({ name: "Mara Pop", attends_church: true });
    const result = await answer(mara.id, {
      status: "no",
      ceremonies: { church: "yes" },
      plus_one: { name: "Vlad Ionescu", menu_type: "standard" },
      children: 2,
    });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    expect(result.body).toMatchObject({ plus_one: { name: "Vlad Ionescu" }, children_count: 2 });

    const vlad = (await allGuests()).find((guest) => guest.name === "Vlad Ionescu")!;
    expect(vlad).toMatchObject({ added_by_rsvp: true, rsvp_status: "no", attends_church: true, church_answer: "yes" });
    expect(await getGuest(mara.id)).toMatchObject({
      partner_id: vlad.id,
      rsvp_status: "no",
      church_answer: "yes",
      children_count: 2,
    });
    expect(await lastSummary()).toBe(
      "Mara Pop replied through their RSVP link: will attend the ceremony only; 2 children; brings plus-one Vlad Ionescu",
    );

    // Not coming anywhere: the plus-one leaves the list and the children go too.
    await answer(mara.id, {
      status: "no",
      ceremonies: { church: "no" },
      plus_one: { name: "Vlad Ionescu", menu_type: "standard" },
      children: 2,
    });
    expect((await allGuests()).some((guest) => guest.name === "Vlad Ionescu")).toBe(false);
    expect(await getGuest(mara.id)).toMatchObject({ children_count: 0, church_answer: "no" });
    expect(await lastSummary()).toContain("can't attend; removed plus-one (deleted guest)");
  });

  it("still drops them for a guest invited to the party only who says no", async () => {
    await setUp();
    const ana = await addGuest({ name: "Ana Pop" });
    await answer(ana.id, { status: "yes", plus_one: { name: "Dan Pop", menu_type: "standard" }, children: 1 });
    await answer(ana.id, { status: "no", plus_one: { name: "Dan Pop", menu_type: "standard" }, children: 1 });
    expect((await allGuests()).map((guest) => guest.name)).toEqual(["Ana Pop"]);
    expect(await getGuest(ana.id)).toMatchObject({ children_count: 0 });
  });
});

describe("head count per place", () => {
  it("counts guests and their children where they said yes", () => {
    const guest = (fields: Record<string, unknown>) =>
      ({
        guest_type: "friend",
        rsvp_status: "pending",
        children_count: 0,
        attends_church: false,
        church_answer: null,
        attends_city_hall: false,
        city_hall_answer: null,
        ...fields,
      }) as unknown as ApiRecord;
    const counts = placeHeadcounts([
      guest({ id: 1, rsvp_status: "no", attends_church: true, church_answer: "yes", children_count: 2 }),
      guest({ id: 2, rsvp_status: "yes", attends_church: true, church_answer: "no", children_count: 1 }),
      guest({ id: 3, rsvp_status: "yes" }),
      guest({ id: 4, guest_type: "bride", rsvp_status: "yes", attends_church: true }),
      guest({ id: 5, attends_church: true }),
    ]);
    const simple = counts.map((count) => [
      count.place,
      count.coming.total,
      count.coming.children,
      count.awaiting.total,
      count.notComing.total,
      count.invited.total,
    ]);
    expect(simple).toEqual([
      // No one at City Hall: left out.
      ["church", 4, 2, 1, 2, 7],
      ["restaurant", 4, 1, 1, 3, 8],
    ]);
  });
});

describe("children report with ceremonies", () => {
  it("lists children who come to a ceremony only as coming, without menus", async () => {
    const { buildChildrenReport } = await import("@/lib/client/children-report");
    const guest = (fields: Record<string, unknown>) =>
      ({
        guest_type: "friend",
        rsvp_status: "pending",
        partner_id: null,
        children_count: 0,
        children_menus: [],
        attends_church: false,
        church_answer: null,
        attends_city_hall: false,
        city_hall_answer: null,
        ...fields,
      }) as unknown as ApiRecord;
    const report = buildChildrenReport([
      guest({
        id: 1,
        name: "Mara",
        rsvp_status: "no",
        attends_church: true,
        church_answer: "yes",
        children_count: 2,
        children_menus: ["child", "child"],
      }),
      guest({ id: 2, name: "Radu", rsvp_status: "yes", children_count: 1, children_menus: ["vegetarian"] }),
    ]);
    expect(report.families.map((family) => [family.parents[0].name, family.status])).toEqual([
      ["Radu", "yes"],
      ["Mara", "ceremony"],
    ]);
    expect([report.coming, report.ceremonyOnly, report.notComing]).toEqual([3, 2, 0]);
    expect(report.menus).toEqual({ child: 0, vegetarian: 1 });
  });
});
