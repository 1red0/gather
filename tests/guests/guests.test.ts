/** Guests, through the API. */
import { beforeEach, describe, expect, it } from "vitest";
import { call } from "../support/api";
import { signIn } from "../support/accounts";
import { allGuests, weddingPartyTable } from "../support/guests";

beforeEach(signIn);

describe("guests", () => {
  it("creates the couple as a pair at the wedding party table", async () => {
    const tableId = await weddingPartyTable();
    expect(
      (
        await call("guests", "POST", {
          body: { name: "Maria", guest_type: "bride", guest_side: "none", menu_type: "standard" },
        })
      ).status,
    ).toBe(422);

    const bride = await call("guests", "POST", {
      body: {
        name: "Maria",
        guest_type: "bride",
        guest_side: "none",
        menu_type: "standard",
        plus_one: true,
        partner: { name: "Andrei", menu_type: "vegetarian" },
      },
    });
    expect(bride.status).toBe(200);
    expect(bride.body).toMatchObject({ guest_type: "bride", rsvp_status: "yes", table_id: tableId, plus_one: true });

    const groom = (await allGuests()).find((guest) => guest.guest_type === "groom");
    expect(groom).toMatchObject({
      name: "Andrei",
      partner_id: bride.body.id,
      plus_one: true,
      rsvp_status: "yes",
      table_id: tableId,
    });

    const second = await call("guests", "POST", {
      body: {
        name: "X",
        guest_type: "bride",
        guest_side: "none",
        menu_type: "standard",
        plus_one: true,
        partner: { name: "Y", menu_type: "standard" },
      },
    });
    expect(second.status).toBe(409);

    expect((await call("guestPartner", "DELETE", { params: { id: String(bride.body.id) } })).status).toBe(409);
    expect(
      (await call("guestRsvp", "PATCH", { params: { id: String(bride.body.id) }, body: { status: "no" } })).status,
    ).toBe(422);
  });

  it("seats godparents at the wedding party table", async () => {
    const body = { name: "Nas", guest_type: "godparent", guest_side: "both", menu_type: "standard" };
    const tableId = await weddingPartyTable();
    expect((await call("guests", "POST", { body })).body).toMatchObject({ rsvp_status: "yes", table_id: tableId });
  });

  it("keeps a plus-one aligned with their guest", async () => {
    const table = await call("tables", "POST", { body: { table_type: "guests" } });
    const other = await call("tables", "POST", { body: { table_type: "guests" } });
    const guest = await call("guests", "POST", {
      body: {
        name: "Ioana",
        guest_type: "friend",
        guest_side: "groom",
        menu_type: "standard",
        table_id: table.body.id,
        plus_one: true,
        partner: { name: "Mihai", menu_type: "standard", phone: "+40 712 345 678" },
      },
    });
    const id = String(guest.body.id);
    const partnerId = guest.body.partner_id as number;
    expect(partnerId).toBeTypeOf("number");

    await call("guest", "PATCH", { params: { id }, body: { table_id: other.body.id, guest_type: "family" } });
    await call("guestRsvp", "PATCH", { params: { id }, body: { status: "no" } });
    const partner = await call("guest", "GET", { params: { id: String(partnerId) } });
    expect(partner.body).toMatchObject({
      table_id: other.body.id,
      guest_type: "family",
      guest_side: "groom",
      rsvp_status: "no",
      plus_one: false,
    });

    await call("guestPartner", "DELETE", { params: { id } });
    expect((await call("guest", "GET", { params: { id } })).body).toMatchObject({ partner_id: null, plus_one: false });

    const relinked = await call("guestPartner", "PATCH", { params: { id }, body: { partner_guest_id: partnerId } });
    expect(relinked.body.partner_id).toBe(partnerId);

    await call("guest", "DELETE", { params: { id } });
    expect(await allGuests()).toHaveLength(0);
  });

  it("validates phones, sides and unknown fields", async () => {
    const base = { name: "Dan", guest_type: "friend", guest_side: "bride", menu_type: "standard" };
    expect((await call("guests", "POST", { body: { ...base, phone: "12" } })).status).toBe(422);
    expect((await call("guests", "POST", { body: { ...base, phone: "abc-1234567" } })).status).toBe(422);
    expect((await call("guests", "POST", { body: { ...base, guest_side: "none" } })).status).toBe(422);
    expect((await call("guests", "POST", { body: { ...base, extra: true } })).status).toBe(422);
    expect((await call("guests", "POST", { body: { ...base, table_id: 999 } })).status).toBe(422);
  });

  it("searches names case-insensitively and treats wildcards literally", async () => {
    const base = { guest_type: "friend", guest_side: "bride", menu_type: "standard" };
    await call("guests", "POST", { body: { ...base, name: "Elena Popescu" } });
    await call("guests", "POST", { body: { ...base, name: "100% Fun" } });
    expect((await call("guestsByName", "GET", { params: { name: "popes" } })).body).toHaveLength(1);
    expect((await call("guestsByName", "GET", { params: { name: "%" } })).body).toHaveLength(1);
    expect((await call("guestsByType", "GET", { params: { type: "friend" } })).body).toHaveLength(2);
  });
});
