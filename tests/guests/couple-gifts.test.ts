/** A pair gives one gift, recorded on the guest who brings the plus-one. */

import { sql } from "kysely";
import { beforeEach, describe, expect, it } from "vitest";

import { getDb } from "@/server/db";
import { acrossEvents } from "@/server/db/event-scope";
import { itemAt } from "@/shared/item-at";

import { call, refusedWith } from "../support/api";
import { signIn } from "../support/accounts";
import { type Rec, addGuest, getGuest, patchGuest } from "../support/guests";
import { withOldDatabase } from "../support/databases";

beforeEach(signIn);
const pair = (id: number, partnerId: number) =>
  call("guestPartner", "PATCH", { params: { id: String(id) }, body: { partner_guest_id: partnerId } });
const unpair = (id: number) => call("guestPartner", "DELETE", { params: { id: String(id) } });

describe("one gift per couple", () => {
  it("is recorded on the guest who brings the plus-one, never on the plus-one", async () => {
    const dan = await addGuest({
      name: "Dan Ion",
      gift_amount: 500,
      plus_one: true,
      partner: { name: "Ioana Ion", menu_type: "standard" },
    });
    const ioanaId = dan.partner_id as number;
    expect((await patchGuest(ioanaId, { gift_amount: 100 })).status).toBe(422);
    expect((await patchGuest(ioanaId, { gift_amount: 100 })).body.detail).toBe(
      "A couple's gift is recorded on the guest who brings the plus-one",
    );
    // Other edits of the plus-one, and an empty amount, are fine.
    expect((await patchGuest(ioanaId, { name: "Ioana Ionescu", gift_amount: null })).status).toBe(200);
    expect((await patchGuest(dan.id, { gift_amount: 800 })).body).toMatchObject({ gift_amount: 800 });
    expect(await getGuest(ioanaId)).toMatchObject({ gift_amount: null });
  });

  it("keeps lei and euros apart, and adds each on its own", async () => {
    const dan = await addGuest({ name: "Dan Ion", gift_amount: 300 });
    const ioana = await addGuest({ name: "Ioana Ion", gift_amount: 200, gift_amount_eur: 100 });
    await pair(dan.id, ioana.id);
    expect(await getGuest(dan.id)).toMatchObject({ gift_amount: 500, gift_amount_eur: 100 });
    expect(await getGuest(ioana.id)).toMatchObject({ gift_amount: null, gift_amount_eur: null });
    expect((await patchGuest(ioana.id, { gift_amount_eur: 50 })).status).toBe(422);
    expect((await patchGuest(dan.id, { gift_amount_eur: 150 })).body).toMatchObject({
      gift_amount: 500,
      gift_amount_eur: 150,
    });
  });

  it("adds the plus-one's amount to their guest's when they are linked, and frees it once unlinked", async () => {
    const dan = await addGuest({ name: "Dan Ion", gift_amount: 300 });
    const ioana = await addGuest({ name: "Ioana Ion", gift_amount: 200 });
    expect((await pair(dan.id, ioana.id)).status).toBe(200);
    expect(await getGuest(dan.id)).toMatchObject({ gift_amount: 500, partner_id: ioana.id });
    expect(await getGuest(ioana.id)).toMatchObject({ gift_amount: null });

    // Undo splits them again.
    const entry = itemAt((await call("history", "GET", { query: "limit=1" })).body as Rec[], 0);
    expect((await call("undo", "POST", { params: { id: String(entry.id) } })).status).toBe(200);
    expect(await getGuest(dan.id)).toMatchObject({ gift_amount: 300, partner_id: null });
    expect(await getGuest(ioana.id)).toMatchObject({ gift_amount: 200 });

    // Only the plus-one had a gift: it moves to the guest.
    await patchGuest(dan.id, { gift_amount: null });
    await pair(dan.id, ioana.id);
    expect(await getGuest(dan.id)).toMatchObject({ gift_amount: 200 });

    // Unlinked: the amount stays with the guest, and the other one can get their own.
    expect((await unpair(ioana.id)).status).toBe(200);
    expect(await getGuest(dan.id)).toMatchObject({ gift_amount: 200 });
    expect((await patchGuest(ioana.id, { gift_amount: 150 })).body).toMatchObject({ gift_amount: 150 });
  });

  it("also holds for a new plus-one, godparents and a plus-one named on the RSVP link", async () => {
    await call("tables", "POST", { body: { table_type: "wedding_party" } });
    const nas = await addGuest({ name: "Nașul Pop", guest_type: "godparent", gift_amount: 1000 });
    const nasa = await addGuest({ name: "Nașa Pop", guest_type: "godparent", gift_amount: 1000 });
    await pair(nas.id, nasa.id);
    expect(await getGuest(nas.id)).toMatchObject({ gift_amount: 2000 });
    expect(await getGuest(nasa.id)).toMatchObject({ gift_amount: null });
    expect((await patchGuest(nasa.id, { gift_amount: 5 })).status).toBe(422);

    const mara = await addGuest({ name: "Mara Pop", gift_amount: 400 });
    const { token } = (await call("rsvpLink", "POST", { params: { id: String(mara.id) } })).body as { token: string };
    const answer = await call("publicRsvp", "POST", {
      params: { token },
      body: { status: "yes", menus: {}, plus_one: { name: "Vlad Ionescu", menu_type: "standard" } },
    });
    const vladId = (answer.body.plus_one as Rec).id;
    expect(await getGuest(mara.id)).toMatchObject({ gift_amount: 400 });
    expect((await patchGuest(vladId, { gift_amount: 50 })).status).toBe(422);
  });

  it("is never recorded on the bride or groom", async () => {
    await call("tables", "POST", { body: { table_type: "wedding_party" } });
    const couple = {
      name: "Maria",
      guest_type: "bride",
      guest_side: "none",
      menu_type: "standard",
      plus_one: true,
      partner: { name: "Andrei", menu_type: "standard" },
    };
    const refused = await call("guests", "POST", { body: { ...couple, gift_amount: 20 } });
    expect(refused).toMatchObject({ status: 422, body: refusedWith("coupleGivesNoGift") });

    const bride = await addGuest(couple);
    for (const id of [bride.id, bride.partner_id as number]) {
      expect(await patchGuest(id, { gift_amount: 10 })).toMatchObject({
        status: 422,
        body: refusedWith("coupleGivesNoGift"),
      });
      expect((await patchGuest(id, { phone: "0712345678", gift_amount: null })).status).toBe(200);
    }
  });

  it("leaves out an amount recorded on the bride or groom before that, and clears it when they are saved", async () => {
    await call("tables", "POST", { body: { table_type: "wedding_party" } });
    const bride = await addGuest({
      name: "Maria",
      guest_type: "bride",
      guest_side: "none",
      plus_one: true,
      partner: { name: "Andrei", menu_type: "standard" },
    });
    const db = acrossEvents(await getDb());
    const stored = async () =>
      (await db.selectFrom("guests").select("gift_amount").where("id", "=", bride.id).executeTakeFirstOrThrow())
        .gift_amount;
    await db.updateTable("guests").set({ gift_amount: 500 }).where("id", "=", bride.id).execute();

    expect(await getGuest(bride.id)).toMatchObject({ gift_amount: null });
    expect(await stored()).toBe(500);
    await patchGuest(bride.id, { name: "Maria Pop" });
    expect(await stored()).toBeNull();
  });
});

describe("migration", () => {
  it("moves a plus-one's gift onto their guest, keeping the total", async () => {
    if (process.env.TEST_DATABASE_URL) return;
    await withOldDatabase("2026_12_17_0010_children_and_rsvp_plus_ones", async ({ db, finish }) => {
      const add = async (name: string, type: string, side: string, gift: number | null) =>
        itemAt(
          (
            await sql<{
              id: number;
            }>`INSERT INTO guests (name, guest_type, guest_side, menu_type, gift_amount) VALUES (${name}, ${type}, ${side}, 'standard', ${gift}) RETURNING id`.execute(
              db,
            )
          ).rows,
          0,
        ).id;
      const dan = await add("Dan", "friend", "bride", 300);
      const ioana = await add("Ioana", "friend", "bride", 200);
      const radu = await add("Radu", "friend", "groom", null);
      const ana = await add("Ana", "friend", "groom", 100);
      await add("Solo", "friend", "groom", 50);
      const maria = await add("Maria", "bride", "none", 10);
      const andrei = await add("Andrei", "groom", "none", 20);
      await sql`UPDATE guests SET partner_id = ${ioana}, plus_one = 1 WHERE id = ${dan}`.execute(db);
      await sql`UPDATE guests SET partner_id = ${ana}, plus_one = 1 WHERE id = ${radu}`.execute(db);
      await sql`UPDATE guests SET partner_id = ${andrei}, plus_one = 1 WHERE id = ${maria}`.execute(db);
      await sql`UPDATE guests SET partner_id = ${maria}, plus_one = 1 WHERE id = ${andrei}`.execute(db);
      await finish();
      const gifts = await db.selectFrom("guests").select(["name", "gift_amount"]).orderBy("id").execute();
      expect(gifts.map((row) => [row.name, row.gift_amount])).toEqual([
        ["Dan", 500],
        ["Ioana", null],
        ["Radu", 100],
        ["Ana", null],
        ["Solo", 50],
        ["Maria", 10],
        ["Andrei", 20],
      ]);
    });
  });
});
