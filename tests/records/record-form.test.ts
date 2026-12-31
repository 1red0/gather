import { describe, expect, it } from "vitest";

import { pairingCandidates } from "@/features/guests/model/pairs";
import { changed, pricing, rulesOf, shownField } from "@/features/records/model/editor/form-rules";
import { initialState, type FormState, type Subject } from "@/features/records/model/editor/form-state";
import { guestFacts, newPairing, unlinked } from "@/features/records/model/editor/pairing";
import { beforePairing, changesOf, payloadOf } from "@/features/records/model/editor/payload";
import { pickedHint } from "@/features/records/model/editor/picked-hint";
import type { ResourceKey } from "@/features/records/model/resource-config";
import { resource } from "@/features/records/model/resources";
import type { ApiRecord } from "@/shared/client/api";
import type { Guest, SeatingTable } from "@/shared/domain/records";

const aGuest = (id: number, more: object = {}): ApiRecord => ({
  id,
  name: `Guest ${id}`,
  guest_type: "friend",
  guest_side: "bride",
  menu_type: "standard",
  phone: null,
  partner_id: null,
  plus_one: false,
  table_id: null,
  gift_amount: null,
  children_count: 0,
  children_menus: [],
  attends_church: false,
  attends_city_hall: false,
  ...more,
});
const about = (key: ResourceKey, record: ApiRecord | null, records: ApiRecord[] = []): Subject => ({
  config: resource(key),
  record,
  records,
  tables: [{ id: 7, table_type: "wedding_party", table_number: 1, name: null, available_seats: 2 }] as SeatingTable[],
});
const money = { currency: "RON" as const, format: String };
const filled = (subject: Subject, some: Partial<FormState> = {}): FormState => ({ ...initialState(subject), ...some });
const save = (subject: Subject, form: FormState) => payloadOf(subject, form, rulesOf(subject, form, money));

describe("the form of a guest", () => {
  it("decides side, table and ceremonies for the couple, who are added together", () => {
    const subject = about("guests", null);
    const values = changed(subject, initialState(subject).values, "guest_type", "bride");
    const form = filled(subject, { values, plusOne: { name: " Dan ", menu_type: "standard", phone: "" } });
    const rules = rulesOf(subject, form, money);
    expect(rules.locked).toEqual(expect.arrayContaining(["guest_side", "plus_one", "table_id", "attends_church"]));
    expect(rules.hidden).toEqual(["gift_amount", "gift_amount_eur", "rsvp_status"]);
    const payload = save(subject, form);
    expect(payload).toMatchObject({ guest_side: "none", plus_one: true, table_id: 7, attends_church: true });
    expect(payload).toMatchObject({ partner: { name: "Dan", menu_type: "standard", phone: null } });
    expect(payload).not.toHaveProperty("gift_amount");
    // Back to a friend: the side has to be chosen again.
    expect(changed(subject, values, "guest_type", "friend").guest_side).toBe("");
  });

  it("keeps the gift of a pair on whoever brings the other", () => {
    const [holder, plusOne] = [aGuest(1, { partner_id: 2, gift_amount: 500 }), aGuest(2)];
    const subject = about("guests", plusOne, [holder, plusOne]);
    const form = filled(subject);
    expect(guestFacts(subject, form).giftHolder?.id).toBe(1);
    expect(rulesOf(subject, form, money).locked).toContain("gift_amount");
    expect(save(subject, form)).not.toHaveProperty("gift_amount");
  });

  it("saves a changed gift and fewer children before pairing, and nothing without a pair", () => {
    const guest = aGuest(1, { gift_amount: 100, children_count: 2, children_menus: ["child", "child"] });
    const subject = about("guests", guest, [guest, aGuest(2)]);
    const values = { ...initialState(subject).values, gift_amount: "250" };
    const alone = filled(subject, { values, childMenus: ["child"] });
    expect(beforePairing(subject, alone, save(subject, alone))).toBeNull();
    const paired = { ...alone, partnerMode: "existing" as const, partnerGuestId: "2" };
    expect(beforePairing(subject, paired, save(subject, paired))).toEqual({
      gift_amount: 250,
      children_menus: ["child"],
    });
  });
});

describe("saving a record that is on the list already", () => {
  const changes = (subject: Subject, form: FormState) =>
    changesOf(subject, form, initialState(subject), rulesOf(subject, form, money));

  it("sends only what was changed, so newer answers and details stay", () => {
    const guest = aGuest(1, { phone: "0700", children_count: 1, children_menus: ["child"], table_id: 3 });
    const subject = about("guests", guest, [guest]);
    const form = filled(subject);
    expect(changes(subject, form)).toEqual({});
    const noted = { ...form, values: { ...form.values, notes: "Vine târziu" } };
    expect(changes(subject, noted)).toEqual({ notes: "Vine târziu" });
    const emptied = { ...form, values: { ...form.values, phone: "" }, childMenus: [] };
    expect(changes(subject, emptied)).toEqual({ phone: null, children_menus: [] });
  });

  it("sends what follows from another choice when it isn't stored yet", () => {
    const guest = aGuest(1, { table_id: 3 });
    const subject = about("guests", guest, [guest]);
    const form = filled(subject);
    const godparent = { ...form, values: changed(subject, form.values, "guest_type", "godparent") };
    expect(changes(subject, godparent)).toEqual({
      guest_type: "godparent",
      table_id: 7,
      attends_church: true,
      attends_city_hall: true,
    });
  });

  it("brings back what was typed when godparent was picked by mistake", () => {
    const guest = aGuest(1, { rsvp_status: "no", attends_city_hall: true });
    const subject = about("guests", guest, [guest]);
    const form = filled(subject);
    const slipped = changed(subject, form.values, "guest_type", "godparent");
    expect(rulesOf(subject, { ...form, values: slipped }, money).hints.guest_type).toContain("Nașii vin mereu");
    expect(changes(subject, { ...form, values: changed(subject, slipped, "guest_type", "friend") })).toEqual({});
  });

  it("asks for the answer and the seat of a godparent who becomes an ordinary guest", () => {
    const guest = aGuest(1, { guest_type: "godparent", rsvp_status: "yes", table_id: 7, attends_church: true });
    const subject = about("guests", guest, [guest]);
    const form = filled(subject);
    expect(rulesOf(subject, form, money).hidden).toContain("rsvp_status");
    const family = changed(subject, form.values, "guest_type", "family");
    expect(rulesOf(subject, { ...form, values: family }, money).hidden).not.toContain("rsvp_status");
    expect(changes(subject, { ...form, values: family })).toEqual({
      guest_type: "family",
      rsvp_status: "pending",
      table_id: null,
    });
    // The same answer and table as before are said too: the server would clear them otherwise.
    const kept = { ...form, values: { ...family, rsvp_status: "yes", table_id: "7" } };
    expect(changes(subject, kept)).toEqual({ guest_type: "family", rsvp_status: "yes", table_id: 7 });
  });

  it("asks which answer a new pair keeps only when the two differ, and says who moves", () => {
    const [ana, dan, eva] = [
      aGuest(1, { rsvp_status: "pending" }),
      aGuest(2, { rsvp_status: "no", table_id: 3 }),
      aGuest(3, { rsvp_status: "pending" }),
    ];
    const subject = about("guests", ana, [ana, dan, eva]);
    const picking = (id: string, pairAnswer = "") =>
      filled(subject, { partnerMode: "existing", partnerGuestId: id, pairAnswer });
    expect(guestFacts(subject, picking("3")).answersDiffer).toBe(false);
    expect(guestFacts(subject, picking("2")).answersDiffer).toBe(true);
    expect(pickedHint(picking("2"), guestFacts(subject, picking("2")))).toBe(
      "Guest 1 se mută la aceeași masă cu Guest 2.",
    );
    expect(newPairing(picking("2", "no"))).toEqual({ partner_guest_id: 2, rsvp_status: "no" });
    expect(newPairing(picking("3"))).toEqual({ partner_guest_id: 3 });
  });

  it("goes on with what was typed once a pair is taken apart", () => {
    const [ana, dan] = [aGuest(1, { partner_id: 2, plus_one: true }), aGuest(2)];
    const apart = unlinked(about("guests", ana, [ana, dan]));
    expect(guestFacts(apart, filled(apart)).partner).toBeUndefined();
    expect(pairingCandidates(apart.record as Guest, apart.records as Guest[]).map(({ id }) => id)).toEqual([2]);
  });

  it("leaves an expense's payments alone unless they were changed", () => {
    const payment = { id: 4, paid_on: "2026-12-01", amount: 100, currency: "RON", note: null };
    const subject = about("decorations", { id: 1, name: "Flori", price: 500, currency: "RON", payments: [payment] });
    const form = filled(subject);
    expect(changes(subject, { ...form, values: { ...form.values, price: "600" } })).toEqual({ price: 600 });
    expect(changes(subject, { ...form, payments: [] })).toEqual({ payments: [] });
  });
});

it("keeps the wedding party's table number 1, and frees it for another type", () => {
  const subject = about("tables", null);
  const before = { ...initialState(subject).values, table_type: "guests", capacity: "8", table_number: "3" };
  const party = changed(subject, before, "table_type", "wedding_party");
  expect(party).toMatchObject({ table_number: "1", capacity: "4" });
  expect(changed(subject, party, "table_type", "guests")).toMatchObject({ table_number: "", capacity: "10" });
});

it("asks a church for its fees and a restaurant for its menus", () => {
  const subject = about("venues", null);
  const start = filled(subject, { fees: [{ name: "Service", amount: "300" }] });
  const church = { ...start, values: { ...start.values, venue_type: "church" } };
  expect(save(subject, church)).toMatchObject({ fees: [{ name: "Service", amount: 300 }] });
  expect(save(subject, church)).not.toHaveProperty("price_menu_standard");
  expect(save(subject, { ...start, values: { ...start.values, venue_type: "restaurant" } })).not.toHaveProperty("fees");
});

it("names the currency in a price's label and asks for details only where they are needed", () => {
  const subject = about("other-expenses", null);
  const form = filled(subject);
  const values = { ...form.values, category: "other", currency: "EUR" };
  const field = (name: string) => {
    const found = subject.config.fields.find((item) => item.name === name);
    return found && shownField(found, values, rulesOf(subject, form, money));
  };
  expect(field("price")?.label).toContain("(EUR)");
  expect(subject.config.fields.some(({ name }) => field(name)?.requiredWhen && field(name)?.required)).toBe(true);
});

it("reads the amounts typed in a form, and says what several pieces come to", () => {
  const subject = about("decorations", { id: 1, decoration_type: "flowers", price: 90.5, quantity: 1 });
  expect(initialState(subject).values.price).toBe("90,5");
  const form = filled(subject, { values: { ...initialState(subject).values, price: "2.340", quantity: "13" } });
  expect(save(subject, form)).toMatchObject({ price: 2340, quantity: 13 });
  expect(rulesOf(subject, form, money).hints.price).toMatch(/^13 × 2\.340,00\sRON = 30\.420,00\sRON$/);
  expect(pricing(subject, form)).toEqual({ priced: true, price: 30_420 });
});
