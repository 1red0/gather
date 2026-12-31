/** What someone who may only look finds first on the dashboard. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ceremonyLines, lookUpGuests, menusLine } from "@/features/dashboard/model/at-a-glance";
import { DEFAULT_LANG, setCurrentLang } from "@/shared/i18n";

import { aGuest, aTable } from "../support/records";

beforeAll(() => setCurrentLang("en"));
afterAll(() => setCurrentLang(DEFAULT_LANG));

const guests = [
  aGuest({ id: 1, name: "Ștefan Pop", table_id: 5 }),
  aGuest({ id: 2, name: "Ana Pop", table_id: 5 }),
  aGuest({ id: 3, name: "Dan Rus", table_id: 5, rsvp_status: "no" }),
  aGuest({ id: 4, name: "Mara Rus" }),
];
const tables = [aTable({ id: 5, table_number: 3, name: "Roses" })];

describe("finding someone", () => {
  it("says their table and who else comes to it", () => {
    const [found, ...others] = lookUpGuests(guests, tables, "stefan");
    expect(others).toEqual([]);
    expect(found).toMatchObject({ table: "Table 3 · Roses", mates: ["Ana Pop"] });
  });

  it("says when they have no table, and finds nobody before a name is typed", () => {
    expect(lookUpGuests(guests, tables, "mara")).toMatchObject([{ table: null, mates: [] }]);
    expect(lookUpGuests(guests, tables, "  ")).toEqual([]);
  });

  it("stops after a few", () => {
    const many = Array.from({ length: 20 }, (_, id) => aGuest({ id, name: `Pop ${id}` }));
    expect(lookUpGuests(many, [], "pop")).toHaveLength(6);
  });
});

describe("the ceremonies", () => {
  const nothing = { date: null, time: null, location_name: null };
  const event = { event_date: "2027-06-12", event_time: "17:00", location_name: "Lake house" };

  it("come in the order of the day, with a day only when it is another one", () => {
    const church = { date: "2027-06-12", time: "15:00", location_name: "St. Mary" };
    const city_hall = { date: "2027-06-10", time: "12:00", location_name: null };
    expect(ceremonyLines({ ...event, church, city_hall })).toEqual([
      { name: "Civil ceremony", text: "Thursday, 10 June 2027 · at 12:00" },
      { name: "Religious ceremony", text: "at 15:00 · St. Mary" },
    ]);
  });

  it("are left out when there are none", () => {
    expect(ceremonyLines({ ...event, church: nothing, city_hall: nothing })).toEqual([]);
  });
});

describe("the menus", () => {
  it("fit on a line, without the ones nobody has", () => {
    const [one, other] = [
      aGuest({ menu_type: "standard", children_count: 1, children_menus: ["vegetarian"] }),
      aGuest({ menu_type: "vegetarian" }),
    ];
    expect(menusLine([one, other])).toBe("1 standard, 1 vegetarian, 1 children's vegetarian menu");
    expect(menusLine([])).toBe("");
  });
});
