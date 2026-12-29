/** Tables, through the API. */
import { beforeEach, describe, expect, it } from "vitest";
import { call } from "../support/api";
import { signIn } from "../support/accounts";
import { allGuests, weddingPartyTable } from "../support/guests";

beforeEach(signIn);

describe("tables", () => {
  it("takes 2 to 15 seats, with a usual size per type, and single special tables", async () => {
    expect((await call("tables", "POST", { body: {} })).body).toMatchObject({ table_type: "guests", capacity: 10 });
    const created = await call("tables", "POST", { body: { table_type: "guests", capacity: 2 } });
    expect(created.body).toMatchObject({ capacity: 2, occupied: 0, available_seats: 2 });
    expect((await call("tables", "POST", { body: { capacity: 15 } })).body).toMatchObject({ capacity: 15 });
    for (const capacity of [1, 16, 10.5]) {
      expect((await call("tables", "POST", { body: { capacity } })).status, String(capacity)).toBe(422);
    }
    expect((await call("tables", "POST", { body: { table_type: "guests_8" } })).status).toBe(422);

    await weddingPartyTable();
    expect((await call("tables", "POST", { body: { table_type: "wedding_party" } })).status).toBe(409);

    const id = String(created.body.id);
    expect((await call("table", "PATCH", { params: { id }, body: { capacity: 13 } })).body).toMatchObject({
      capacity: 13,
    });
    // Keeps its seats when only renamed; a new type alone brings that type's usual size.
    expect((await call("table", "PATCH", { params: { id }, body: { name: "Roses" } })).body).toMatchObject({
      capacity: 13,
    });
    expect((await call("table", "PATCH", { params: { id }, body: { table_type: "parents" } })).body).toMatchObject({
      table_type: "parents",
      capacity: 4,
    });
    expect(
      (await call("table", "PATCH", { params: { id }, body: { table_type: "guests", capacity: 6 } })).body,
    ).toMatchObject({ table_type: "guests", capacity: 6 });
    expect((await call("table", "PATCH", { params: { id }, body: { capacity: 16 } })).status).toBe(422);
  });

  it("seats the couple and godparents at a new wedding party table, and keeps it one while they sit there", async () => {
    const first = await weddingPartyTable();
    const couple = await call("guests", "POST", {
      body: {
        name: "Maria",
        guest_type: "bride",
        guest_side: "none",
        menu_type: "standard",
        plus_one: true,
        partner: { name: "Ion", menu_type: "standard" },
      },
    });
    expect(couple.status).toBe(200);
    expect(
      (
        await call("guests", "POST", {
          body: { name: "Nașa", guest_type: "godparent", guest_side: "bride", menu_type: "standard" },
        })
      ).status,
    ).toBe(200);
    const seatsOf = async () =>
      (await allGuests()).filter((guest) => guest.guest_type !== "friend").map((guest) => guest.table_id);
    expect(await seatsOf()).toEqual([first, first, first]);

    // Deleted, the couple and godparents have no table; a new one seats them at once.
    await call("table", "DELETE", { params: { id: String(first) } });
    expect(await seatsOf()).toEqual([null, null, null]);
    expect((await call("tables", "POST", { body: { table_type: "wedding_party", capacity: 2 } })).status).toBe(409);
    const second = await weddingPartyTable();
    expect(await seatsOf()).toEqual([second, second, second]);
    expect((await call("table", "GET", { params: { id: String(second) } })).body).toMatchObject({
      occupied: 3,
      available_seats: 1,
    });

    // It can't stop being the wedding party table while they sit there.
    expect(
      (await call("table", "PATCH", { params: { id: String(second) }, body: { table_type: "guests" } })).status,
    ).toBe(409);
    // Turning another table into it moves them there.
    await call("table", "DELETE", { params: { id: String(second) } });
    const other = await call("tables", "POST", { body: { table_type: "guests" } });
    expect(
      (
        await call("table", "PATCH", {
          params: { id: String(other.body.id) },
          body: { table_type: "wedding_party", capacity: 5 },
        })
      ).body,
    ).toMatchObject({ occupied: 3 });
    expect(await seatsOf()).toEqual([other.body.id, other.body.id, other.body.id]);
  });

  it("lists the wedding party table first and the parents' table second, even when added last", async () => {
    const friends = (await call("tables", "POST", { body: { name: "Prieteni" } })).body.id;
    const parents = (await call("tables", "POST", { body: { table_type: "parents" } })).body.id;
    const colleagues = (await call("tables", "POST", { body: { name: "Colegi" } })).body.id;
    const wedding = await weddingPartyTable();
    const order = [wedding, parents, friends, colleagues];
    expect(((await call("tables", "GET")).body as Array<{ id: number }>).map((table) => table.id)).toEqual(order);
    expect(((await call("availableTables", "GET")).body as Array<{ id: number }>).map((table) => table.id)).toEqual(
      order,
    );
  });

  it("unassigns guests when their table is deleted", async () => {
    const table = await call("tables", "POST", { body: { table_type: "guests" } });
    const guest = await call("guests", "POST", {
      body: { name: "Ana", guest_type: "friend", guest_side: "bride", menu_type: "standard", table_id: table.body.id },
    });
    expect((await call("availableTables", "GET")).body[0]).toMatchObject({ occupied: 1, available_seats: 9 });

    await call("table", "DELETE", { params: { id: String(table.body.id) } });
    expect((await call("guest", "GET", { params: { id: String(guest.body.id) } })).body.table_id).toBeNull();
  });
});
