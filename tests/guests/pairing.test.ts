/** The rules for pairing guests with a plus-one. */
import { beforeEach, describe, expect, it } from "vitest";
import { call } from "../support/api";
import { signIn } from "../support/accounts";
import { add, get, pair, expectRefused, couple } from "./pairs";
import { weddingPartyTable } from "../support/guests";

beforeEach(signIn);

const unpair = (id: number) => call("guestPartner", "DELETE", { params: { id: String(id) } });

describe("pairing a plus-one", () => {
  it("pairs an existing guest once", async () => {
    const ana = await add("Ana Pop");
    const dan = await add("Dan Pop");
    const paired = await pair(ana.id, { partner_guest_id: dan.id });
    expect(paired.status, JSON.stringify(paired.body)).toBe(200);
    expect(paired.body).toMatchObject({ partner_id: dan.id, plus_one: true });
    await expectRefused(await pair(ana.id, { partner_guest_id: dan.id }), 409, "Guest already has a plus-one");
  });

  it("refuses every pairing that would break a pair", async () => {
    const ana = await add("Ana Pop");
    const dan = await add("Dan Pop");
    const eva = await add("Eva Pop");
    const ion = await add("Ion Pop");

    await expectRefused(await pair(ana.id, { partner_guest_id: ana.id }), 422, "A guest cannot be their own plus-one");
    await expectRefused(
      await pair(ana.id, {}),
      422,
      "Provide either an existing partner guest ID or new partner details",
    );
    await expectRefused(await pair(ana.id, { partner_guest_id: 999999 }), 404, "Plus-one guest not found");

    expect((await pair(ana.id, { partner_guest_id: dan.id })).status).toBe(200);
    await expectRefused(await pair(ana.id, { partner_guest_id: eva.id }), 409, "Guest already has a plus-one");
    await expectRefused(
      await pair(dan.id, { partner_guest_id: eva.id }),
      409,
      "Guest is already another guest's plus-one",
    );
    await expectRefused(await pair(eva.id, { partner_guest_id: dan.id }), 409, "Selected guest is already paired");
    await expectRefused(await pair(eva.id, { partner_guest_id: ana.id }), 409, "Selected guest is already paired");
    expect((await pair(eva.id, { partner_guest_id: ion.id })).status).toBe(200);
  });

  it("keeps the bride and groom only with each other", async () => {
    const { bride, groom } = await couple();
    const ana = await add("Ana Pop");
    // Pairing the couple again changes nothing.
    expect((await pair(bride.id, { partner_guest_id: groom.id })).body).toMatchObject({
      id: bride.id,
      partner_id: groom.id,
    });
    await expectRefused(await pair(ana.id, { partner_guest_id: bride.id }), 409, "Selected guest is already paired");
    await expectRefused(await unpair(bride.id), 409, "The bride and groom must remain paired");
    await expectRefused(await unpair(groom.id), 409, "The bride and groom must remain paired");
  });

  it("seats a godparent's new plus-one at the wedding party table", async () => {
    const table = await weddingPartyTable();
    const godparent = await add("Nașa Pop", { guest_type: "godparent" });
    const result = await pair(godparent.id, { new_partner: { name: "Nașul Pop", menu_type: "standard" } });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    const partner = await get(result.body.partner_id);
    expect(partner).toMatchObject({ guest_type: "godparent", table_id: table, guest_side: "bride" });
  });

  it("unpairs from either side, and from a guest without a plus-one", async () => {
    const ana = await add("Ana Pop", { plus_one: true, partner: { name: "Dan Pop", menu_type: "standard" } });
    expect((await unpair(ana.partner_id!)).status).toBe(200);
    expect(await get(ana.id)).toMatchObject({ partner_id: null, plus_one: false });

    const eva = await add("Eva Pop");
    expect((await unpair(eva.id)).status).toBe(200);
    expect(await get(eva.id)).toMatchObject({ plus_one: false });
  });
});
