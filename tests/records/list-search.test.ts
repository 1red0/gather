/** The search box of the lists: it looks at the words people see, not at how a record is stored. */
import { afterEach, describe, expect, it } from "vitest";

import type { ApiRecord } from "@/shared/client/api";
import { recordMatches } from "@/features/records/model/list-search";
import { resource } from "@/features/records/model/resources";
import { type ResourceKey } from "@/features/records/model/resource-config";
import { setCurrentLang } from "@/shared/i18n";

const guest: ApiRecord = {
  id: 4711,
  name: "Ștefan Cristea",
  guest_type: "friend",
  guest_side: "bride",
  menu_type: "vegetarian",
  rsvp_status: "pending",
  phone: "0722 111 222",
  notes: null,
  table_id: 88,
  table_number: 5,
  plus_one: false,
  partner_id: null,
  partner_label: "cu Adela Cristea",
};
const finds = (query: string, record = guest, key: ResourceKey = "guests") =>
  recordMatches(record, resource(key), query);

afterEach(() => setCurrentLang("ro"));

describe("searching a list", () => {
  it("finds names without diacritics, in any order, and by who they come with", () => {
    for (const query of ["Stefan", "ștefan", "ştefan", "cristea stefan", "adela", "0722", ""])
      expect(finds(query), query).toBe(true);
    expect(finds("mihai")).toBe(false);
  });

  it("finds a phone number however it was written", () => {
    const written = { ...guest, phone: "+40 (722) 334-455" };
    for (const query of ["0722", "0722334455", "722334455", "+40722334455", "40722", "(722) 334"])
      expect(finds(query, written), query).toBe(true);
    expect(finds("0733", written)).toBe(false);
    expect(finds("+40722111222")).toBe(true);
    expect(finds("0722 111")).toBe(true);
  });

  it("ignores the names of fields, empty values, codes and ids", () => {
    for (const query of ["null", "false", "guest", "type", "partner_id", "4711", "88", "pending"])
      expect(finds(query), query).toBe(false);
  });

  it("finds what the columns say, in the language shown", () => {
    expect(finds("vegetarian")).toBe(true);
    expect(finds("masa 5")).toBe(true);
    expect(finds("prieten")).toBe(true);
    setCurrentLang("en");
    expect(finds("friend")).toBe(true);
  });

  it("finds a venue by its fees and the notes on its payments", () => {
    const church: ApiRecord = {
      id: 1,
      name: "Sf. Ana",
      venue_type: "church",
      fees: [{ name: "Slujbă", amount: 500 }],
      payments: [{ id: 1, note: "avans" }],
    };
    for (const query of ["slujba", "avans", "biserica"]) expect(finds(query, church, "venues"), query).toBe(true);
    expect(finds("amount", church, "venues")).toBe(false);
  });
});
