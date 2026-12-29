/**
 * Guest list filters: every guest property can be filtered on, filters
 * combine, and they read the guests exactly as the API returns them.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { ApiRecord } from "@/lib/client/api";
import {
  activeFilterCount,
  applyFilters,
  guestFilters,
  LIST_FILTERS,
  rsvpLinkState,
  type FilterState,
} from "@/lib/client/filters";
import { setCurrentLang } from "@/lib/i18n";

import { call as callRoute, signIn, type Routes } from "./helpers";

let nextId = 1;
function guest(fields: Partial<ApiRecord>): ApiRecord {
  return {
    id: nextId++,
    name: "Guest",
    guest_type: "friend",
    guest_side: "bride",
    phone: null,
    partner_id: null,
    plus_one: false,
    rsvp_status: "pending",
    table_id: null,
    menu_type: "standard",
    gift_amount: null,
    rsvp_token: null,
    rsvp_responded_at: null,
    attends_church: false,
    attends_city_hall: false,
    ...fields,
  };
}

const names = (records: ApiRecord[]) => records.map((record) => record.name).sort();
const filter = (records: ApiRecord[], state: FilterState) => names(applyFilters(records, guestFilters(), state));

describe("guest filters (unit)", () => {
  const ana = guest({
    name: "Ana",
    guest_type: "family",
    guest_side: "bride",
    rsvp_status: "yes",
    table_id: 1,
    phone: "0712",
    gift_amount: 500,
    rsvp_token: "a",
    rsvp_responded_at: 1,
  });
  const dan = guest({
    name: "Dan",
    guest_type: "friend",
    guest_side: "groom",
    menu_type: "vegetarian",
    table_id: 2,
    rsvp_token: "d",
  });
  const ioana = guest({
    name: "Ioana",
    guest_type: "friend",
    guest_side: "groom",
    menu_type: "vegetarian",
    table_id: 2,
  });
  dan.partner_id = ioana.id;
  const nas = guest({ name: "Nas", guest_type: "godparent", guest_side: "both", rsvp_status: "yes", gift_amount: 0 });
  const maria = guest({ name: "Maria", guest_type: "bride", guest_side: "none", rsvp_status: "yes" });
  const andrei = guest({
    name: "Andrei",
    guest_type: "groom",
    guest_side: "none",
    rsvp_status: "yes",
    partner_id: maria.id,
  });
  const radu = guest({ name: "Radu", rsvp_status: "no", phone: "" });
  for (const couple of [maria, andrei, nas]) Object.assign(couple, { attends_church: true, attends_city_hall: true });
  dan.attends_church = true;
  ioana.attends_city_hall = true;
  const all = [ana, dan, ioana, nas, maria, andrei, radu];

  it("has a filter for every guest property shown or edited", () => {
    expect(guestFilters().map((item) => item.key)).toEqual([
      "guest_type",
      "guest_side",
      "rsvp_status",
      "menu_type",
      "table_id",
      "ceremonies",
      "company",
      "children",
      "phone",
      "gift_amount",
      "rsvp_link",
    ]);
    expect(LIST_FILTERS.guests).toBe(guestFilters);
    expect(LIST_FILTERS.tasks).toBeUndefined();
  });

  it("shows everyone when nothing is chosen", () => {
    expect(applyFilters(all, guestFilters(), {})).toBe(all);
    expect(filter(all, { guest_side: "" })).toHaveLength(all.length);
  });

  it("filters by fixed values", () => {
    expect(filter(all, { guest_type: "friend" })).toEqual(["Dan", "Ioana", "Radu"]);
    expect(filter(all, { guest_side: "groom" })).toEqual(["Dan", "Ioana"]);
    expect(filter(all, { guest_side: "none" })).toEqual(["Andrei", "Maria"]);
    expect(filter(all, { rsvp_status: "no" })).toEqual(["Radu"]);
    expect(filter(all, { rsvp_status: "pending" })).toEqual(["Dan", "Ioana"]);
    expect(filter(all, { menu_type: "vegetarian" })).toEqual(["Dan", "Ioana"]);
  });

  it("filters by table, including guests without one", () => {
    expect(filter(all, { table_id: "2" })).toEqual(["Dan", "Ioana"]);
    expect(filter(all, { table_id: "unassigned" })).toEqual(["Andrei", "Maria", "Nas", "Radu"]);
    const table = guestFilters().find((item) => item.key === "table_id")!;
    expect(table.options(all).map(([value]) => value)).toEqual(["1", "2", "unassigned"]);
    expect(table.options([ana]).map(([value]) => value)).toEqual(["1"]);
  });

  it("filters by plus-one: alone, bringing one, or being one", () => {
    expect(filter(all, { company: "alone" })).toEqual(["Ana", "Nas", "Radu"]);
    expect(filter(all, { company: "brings" })).toEqual(["Andrei", "Dan", "Maria"]);
    expect(filter(all, { company: "is_plus_one" })).toEqual(["Ioana"]);
  });

  it("filters by phone, gift and RSVP link", () => {
    expect(filter(all, { phone: "yes" })).toEqual(["Ana"]);
    expect(filter(all, { phone: "no" })).toHaveLength(all.length - 1);
    expect(filter(all, { gift_amount: "yes" })).toEqual(["Ana"]);
    expect(filter(all, { gift_amount: "no" })).toContain("Nas");
    expect(filter(all, { rsvp_link: "replied" })).toEqual(["Ana"]);
    // Ioana is Dan's plus-one and shares the link he holds.
    expect(filter(all, { rsvp_link: "sent" })).toEqual(["Dan", "Ioana"]);
    expect(filter(all, { rsvp_link: "none" })).toEqual(["Andrei", "Maria", "Nas", "Radu"]);
    expect(all.map((record) => rsvpLinkState(record, all))).toEqual([
      "replied",
      "sent",
      "sent",
      "none",
      "none",
      "none",
      "none",
    ]);
  });

  it("filters by the ceremonies a guest comes to", () => {
    expect(filter(all, { ceremonies: "both" })).toEqual(["Andrei", "Maria", "Nas"]);
    expect(filter(all, { ceremonies: "church" })).toEqual(["Dan"]);
    expect(filter(all, { ceremonies: "city_hall" })).toEqual(["Ioana"]);
    expect(filter(all, { ceremonies: "none" })).toEqual(["Ana", "Radu"]);
    expect(filter(all, { ceremonies: "church", guest_side: "bride" })).toEqual([]);
  });

  it("combines filters: a guest must match all of them", () => {
    expect(filter(all, { guest_side: "groom", company: "brings" })).toEqual(["Dan"]);
    expect(filter(all, { rsvp_status: "yes", company: "alone", guest_type: "family" })).toEqual(["Ana"]);
    expect(filter(all, { rsvp_status: "no", table_id: "1" })).toEqual([]);
    expect(activeFilterCount(guestFilters(), { rsvp_status: "no", table_id: "1", phone: "" })).toBe(2);
  });

  it("each option of each filter matches a part of the list, and the parts cover it", () => {
    for (const item of guestFilters()) {
      const options = item.options(all);
      expect(options.length).toBeGreaterThan(0);
      const matched = options.flatMap(([value]) => filter(all, { [item.key]: value }));
      // Options are exclusive and complete: each guest is in exactly one.
      expect(matched.sort()).toEqual(names(all));
    }
  });
});

describe("guest filter labels", () => {
  afterEach(() => setCurrentLang("ro"));

  it("follows the chosen language", () => {
    setCurrentLang("en");
    const english = guestFilters().find((item) => item.key === "company")!;
    expect(english.label).toBe("Plus-one");
    expect(english.options([])[0][1]).toBe("Comes alone");
    setCurrentLang("ro");
    const romanian = guestFilters().find((item) => item.key === "company")!;
    expect(romanian.label).toBe("Însoțitor");
    expect(guestFilters().find((item) => item.key === "guest_side")!.allLabel).toBe("Toate părțile");
    expect(
      guestFilters()
        .find((item) => item.key === "table_id")!
        .options([guest({ table_id: 3 })])[0][1],
    ).toBe("Masa 3");
  });
});

describe("guest filters on guests from the API", () => {
  let routes: Record<string, Routes>;
  const call = (route: string, method: keyof Routes, options?: Parameters<typeof callRoute>[2]) =>
    callRoute(routes[route], method, options);

  beforeAll(async () => {
    routes = {
      guests: await import("@/app/api/v1/guests/route"),
      rsvpLink: await import("@/app/api/v1/guests/[id]/rsvp-link/route"),
      publicRsvp: await import("@/app/api/rsvp/[token]/route"),
      tables: await import("@/app/api/v1/tables/route"),
    } as Record<string, Routes>;
  });
  beforeEach(signIn);

  it("reads the fields the API returns", async () => {
    const table = await call("tables", "POST", { body: { table_type: "guests" } });
    const add = async (body: Record<string, unknown>) => {
      const result = await call("guests", "POST", {
        body: { guest_side: "bride", guest_type: "friend", menu_type: "standard", ...body },
      });
      expect(result.status).toBe(200);
      return result.body as ApiRecord;
    };
    await add({ name: "Ana", phone: "+40 712 345 678", gift_amount: 300, table_id: table.body.id });
    const dan = await add({
      name: "Dan",
      guest_side: "groom",
      plus_one: true,
      partner: { name: "Ioana", menu_type: "vegetarian" },
    });
    const radu = await add({ name: "Radu", guest_type: "family" });

    const { token } = (await call("rsvpLink", "POST", { params: { id: String(radu.id) } })).body as { token: string };
    await call("rsvpLink", "POST", { params: { id: String(dan.id) } });
    const answered = await call("publicRsvp", "POST", { params: { token }, body: { status: "no" } });
    expect(answered.status).toBe(200);

    const guests = (await call("guests", "GET")).body as ApiRecord[];
    expect(guests).toHaveLength(4);
    expect(filter(guests, { phone: "yes" })).toEqual(["Ana"]);
    expect(filter(guests, { gift_amount: "yes" })).toEqual(["Ana"]);
    expect(filter(guests, { table_id: String(table.body.id) })).toEqual(["Ana"]);
    expect(filter(guests, { company: "brings" })).toEqual(["Dan"]);
    expect(filter(guests, { company: "is_plus_one" })).toEqual(["Ioana"]);
    expect(filter(guests, { company: "alone" })).toEqual(["Ana", "Radu"]);
    expect(filter(guests, { guest_side: "groom" })).toEqual(["Dan", "Ioana"]);
    expect(filter(guests, { menu_type: "vegetarian" })).toEqual(["Ioana"]);
    expect(filter(guests, { rsvp_status: "no" })).toEqual(["Radu"]);
    expect(filter(guests, { rsvp_link: "replied" })).toEqual(["Radu"]);
    expect(filter(guests, { rsvp_link: "sent" })).toEqual(["Dan", "Ioana"]);
    expect(filter(guests, { rsvp_link: "none" })).toEqual(["Ana"]);
    expect(filter(guests, { guest_type: "family", rsvp_link: "replied", rsvp_status: "no" })).toEqual(["Radu"]);
  });
});
