/** Several guests changed or deleted at once: one change, taken back in one go. */
import { beforeEach, describe, expect, it } from "vitest";

import { demoApi } from "@/features/demo/model/demo";
import { changeGroups } from "@/features/guests/model/picked-choices";
import { translateSummary } from "@/features/history/model/history-text";
import type { Guest, SeatingTable } from "@/shared/domain/records";
import { setCurrentLang } from "@/shared/i18n";
import { signIn } from "../support/accounts";
import { call, ok, refusedWith } from "../support/api";
import { addGuest, allGuests, getGuest } from "../support/guests";
import { history, lastChange, undo } from "../support/history";

beforeEach(signIn);

const change = (guest_ids: number[], what: object) =>
  call("pickedGuests", "PATCH", { body: { guest_ids, change: what } });
const erase = (guest_ids: number[]) => call("pickedGuests", "DELETE", { body: { guest_ids } });
const newTable = async (seats: number) =>
  (await ok("tables", "POST", { body: { table_type: "guests", capacity: seats } })).id as number;

/** Ana with her plus-one, and Dan. */
async function someGuests() {
  const ana = await addGuest({
    name: "Ana Pop",
    plus_one: true,
    partner: { name: "Barbu Pop", menu_type: "standard" },
  });
  const dan = await addGuest({ name: "Dan Ion" });
  const barbu = (await allGuests()).find(({ name }) => name === "Barbu Pop")!;
  return { ana: ana.id, barbu: barbu.id, dan: dan.id };
}

describe("changing the picked guests", () => {
  it("changes them and their plus-ones as one change that Undo takes back", async () => {
    const { ana, barbu, dan } = await someGuests();
    const { status, body } = await change([ana, dan], { rsvp_status: "yes" });
    expect({ status, changed: body.changed }).toEqual({ status: 200, changed: 3 });
    expect((await allGuests()).map((guest) => guest.rsvp_status)).toEqual(["yes", "yes", "yes"]);
    expect(await lastChange()).toMatchObject({ id: body.change_id, summary: "Set RSVP of 3 guests to yes" });

    expect((await undo(body.change_id)).status).toBe(200);
    for (const id of [ana, barbu, dan]) expect(await getGuest(id)).toMatchObject({ rsvp_status: "pending" });
  });

  it("changes a pair once when both are picked", async () => {
    const { ana, barbu } = await someGuests();
    expect((await change([barbu, ana], { guest_side: "groom" })).body.changed).toBe(2);
    expect(await getGuest(ana)).toMatchObject({ guest_side: "groom", partner_id: barbu });
  });

  it("changes their type and who comes to a ceremony", async () => {
    const { ana, dan } = await someGuests();
    await change([ana, dan], { guest_type: "family" });
    await change([ana, dan], { attends_church: true });
    expect(await getGuest(dan)).toMatchObject({ guest_type: "family", attends_church: true });
    await change([dan], { attends_church: false });
    expect(await getGuest(dan)).toMatchObject({ attends_church: false });
  });

  it("seats all of them or nobody", async () => {
    const { ana, dan } = await someGuests();
    const small = await newTable(2);
    expect((await change([ana, dan], { table_id: small })).status).toBe(409);
    expect((await allGuests()).map(({ table_id }) => table_id)).toEqual([null, null, null]);

    const large = await newTable(4);
    expect((await change([ana, dan], { table_id: large })).status).toBe(200);
    expect((await allGuests()).map(({ table_id }) => table_id)).toEqual([large, large, large]);
    await change([ana], { table_id: null });
    expect(await getGuest(dan)).toMatchObject({ table_id: large });
    expect(await getGuest(ana)).toMatchObject({ table_id: null });
  });

  it("leaves the couple, the godparents and guests who are gone alone", async () => {
    const { ana } = await someGuests();
    const godfather = await addGuest({ name: "Ion Dinu", guest_type: "godparent" });
    expect(await change([ana, godfather.id], { guest_side: "groom" })).toEqual({
      status: 422,
      body: refusedWith("partyOneByOne"),
    });
    expect(await change([ana, 9999], { guest_side: "groom" })).toEqual({
      status: 422,
      body: refusedWith("guestsNotFound"),
    });
    expect(await getGuest(ana)).toMatchObject({ guest_side: "bride" });
  });

  it("takes one known change at a time", async () => {
    const { ana } = await someGuests();
    expect((await change([ana], { guest_type: "bride" })).status).toBe(422);
    expect((await change([ana], { rsvp_status: "yes", guest_side: "groom" })).status).toBe(422);
    expect((await change([], { rsvp_status: "yes" })).status).toBe(422);
  });
});

describe("deleting the picked guests", () => {
  it("keeps a plus-one who isn't picked, and says how many went", async () => {
    const { ana, barbu, dan } = await someGuests();
    expect((await erase([ana, dan])).status).toBe(200);
    expect(await allGuests()).toMatchObject([{ id: barbu, partner_id: null }]);
    expect(await lastChange()).toMatchObject({ summary: "Deleted 2 guests" });
    expect(JSON.stringify(await history())).not.toContain("Ana Pop");
  });

  it("deletes both of a pair when both are picked", async () => {
    const { ana, barbu, dan } = await someGuests();
    await erase([ana, barbu]);
    expect((await allGuests()).map(({ id }) => id)).toEqual([dan]);
  });
});

it("says each change in the history in the reader's language", () => {
  setCurrentLang("ro");
  const told = {
    "Set RSVP of 3 guests to yes": "3 invitați modificați: Vin",
    "Set the side of 20 guests to groom": "20 de invitați modificați: Partea mirelui",
    "Seated 3 guests at table 4": "La masa 4: 3 invitați",
  };
  for (const [english, romanian] of Object.entries(told)) expect(translateSummary(english)).toBe(romanian);
  for (const summary of [
    "Took 1 guest off their tables",
    "Added 2 guests to the church list",
    "Took 2 guests off the City Hall list",
  ])
    expect(translateSummary(summary)).not.toBe(summary);
});

it("offers every table but the couple's, with its free seats", () => {
  setCurrentLang("en");
  const tables = [
    { id: 1, table_type: "wedding_party", table_number: 1, name: null, capacity: 8 },
    { id: 2, table_type: "guests", table_number: 2, name: null, capacity: 8 },
  ] as SeatingTable[];
  const seats = changeGroups(tables, [] as Guest[]).find(({ label }) => label === "Table");
  expect(seats?.options.map(({ change: what }) => what)).toEqual([{ table_id: 2 }, { table_id: null }]);
  expect(seats?.options[0]?.label).toContain("8 free seats");
});

describe("in the demo", () => {
  interface DemoGuest {
    id: number;
    guest_type: string;
    partner_id: number | null;
    guest_side: string;
  }
  const listed = async (demo: ReturnType<typeof demoApi>) =>
    (await demo("/api/v1/guests", "GET", undefined)) as DemoGuest[];

  it("changes and deletes them too", async () => {
    const demo = demoApi();
    const guests = await listed(demo);
    const paired = guests.find(({ guest_type, partner_id }) => guest_type === "friend" && partner_id)!;
    const alone = guests.find(
      ({ id, guest_type, partner_id }) =>
        guest_type === "friend" && !partner_id && !guests.some((other) => other.partner_id === id),
    )!;
    const guest_ids = [paired.id, alone.id];
    const answer = (await demo("/api/v1/guests/picked", "PATCH", {
      guest_ids,
      change: { guest_side: "both" },
    })) as { changed: number; change_id: number };
    expect(answer.changed).toBe(3);
    const side = async (id: number) => (await listed(demo)).find((guest) => guest.id === id)?.guest_side;
    expect(await side(paired.partner_id!)).toBe("both");
    await demo(`/api/v1/history/${answer.change_id}/undo`, "POST", undefined);
    expect(await side(paired.id)).toBe(paired.guest_side);

    await demo("/api/v1/guests/picked", "DELETE", { guest_ids });
    const left = await listed(demo);
    expect(left).toHaveLength(guests.length - 2);
    expect(left.find(({ id }) => id === paired.partner_id)).toMatchObject({ partner_id: null });
  });
});
