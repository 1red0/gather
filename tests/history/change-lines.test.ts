/** The details of a change in the history: words people use, in Romanian. */
import { beforeEach, describe, expect, it } from "vitest";

import { addedGuests, changeLines, type Entry, type Listed, namesFor } from "@/features/history/model/changes";

import { signIn } from "../support/accounts";
import { at, call, ok } from "../support/api";
import { addGuest, patchGuest } from "../support/guests";

beforeEach(signIn);

const entries = async () => (await ok("history", "GET", { query: "limit=100" })) as Entry[];

/** The lines of the latest change whose summary starts like this, as the History page shows them. */
async function linesOf(summary: string): Promise<string[]> {
  const [tables, guests, venues] = await Promise.all(
    (["tables", "guests", "venues"] as const).map((list) => ok(list, "GET", { query: "limit=100" })),
  );
  const all = await entries();
  const entry = all.find((one) => one.summary.startsWith(summary))!;
  return changeLines(entry, namesFor(all, { tables, guests, venues } as Listed));
}

const latest = () => linesOf("");

const addTable = async (fields: Record<string, unknown> = {}) =>
  (await ok("tables", "POST", { body: { table_type: "guests", ...fields } })) as { id: number; table_number: number };

describe("the details of a change", () => {
  it("say who a guest comes with and where they are invited", async () => {
    const dan = await addGuest({ name: "Dan" });
    const ioana = await addGuest({ name: "Ioana", attends_church: true });
    await ok("guestPartner", "PATCH", at(dan.id, { partner_guest_id: ioana.id }));
    expect(await latest()).toEqual(["Dan: Vine cu: nimeni → Ioana", "Dan: Invitat la biserică: Nu → Da"]);
  });

  it("give choices and children in words", async () => {
    const dan = await addGuest({ name: "Dan" });
    await patchGuest(dan.id, { guest_side: "groom", children_menus: ["child", "vegetarian"] });
    expect(await latest()).toEqual([
      "Dan: Parte: Partea miresei → Partea mirelui",
      "Dan: Copii: 0 copii → 2 copii (1 vegetarian)",
    ]);
  });

  it("call a table by the number on its card, also once it is deleted", async () => {
    const [first, second] = [await addTable(), await addTable()];
    await call("table", "DELETE", at(first.id));
    const third = await addTable();
    expect(third.table_number).toBe(first.table_number);
    const dan = await addGuest({ name: "Dan", table_id: second.id });
    await patchGuest(dan.id, { table_id: third.id });
    const line = `Dan: Masă: Masa ${second.table_number} → Masa ${third.table_number}`;
    expect(await latest()).toEqual([line]);
    await call("table", "DELETE", at(second.id));
    expect(await linesOf("Seated Dan")).toEqual([line]);
  });
});

it("names the guests that taking an entry back would erase", async () => {
  await addGuest({ name: "Dan", plus_one: true, partner: { name: "Ioana", menu_type: "standard" } });
  const [added] = await entries();
  expect(addedGuests(added!)).toEqual(["Dan", "Ioana"]);
});
