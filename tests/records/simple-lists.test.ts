/** The lists that are plain rows, through the API. */
import { beforeEach, describe, expect, it } from "vitest";
import { call } from "../support/api";
import { signIn } from "../support/accounts";

beforeEach(signIn);

describe("simple resources", () => {
  it("creates, reads, updates and deletes a venue", async () => {
    const created = await call("venues", "POST", { body: { name: "Lake house", price_drinks: 120 } });
    expect(created.status).toBe(200);
    expect(created.body).toMatchObject({
      name: "Lake house",
      price_drinks: 120,
      drinks_price_mode: "fixed_per_person",
    });

    const id = String(created.body.id);
    const patched = await call("venue", "PATCH", {
      params: { id },
      body: { price_menu_standard: 350.5, price_menu_child_vegetarian: 120 },
    });
    expect(patched.body).toMatchObject({
      price_menu_standard: 350.5,
      price_menu_child_vegetarian: 120,
      price_drinks: 120,
      drinks_price_mode: "fixed_per_person",
    });

    // The final drinks price can be entered later and cleared again.
    expect(patched.body).toMatchObject({ price_drinks_total: null });
    expect(
      (
        await call("venue", "PATCH", {
          params: { id },
          body: { drinks_price_mode: "average_per_person", price_drinks_total: 9500.5 },
        })
      ).body,
    ).toMatchObject({ price_drinks: 120, price_drinks_total: 9500.5 });
    expect((await call("venue", "PATCH", { params: { id }, body: { price_drinks_total: null } })).body).toMatchObject({
      price_drinks_total: null,
    });

    expect((await call("venue", "PATCH", { params: { id }, body: { name: null } })).status).toBe(422);
    expect((await call("venue", "PATCH", { params: { id }, body: { unknown: 1 } })).status).toBe(422);

    expect((await call("venue", "DELETE", { params: { id } })).body).toEqual({ ok: true });

    // Churches and City Halls list fees one by one; they survive an unrelated edit and can be cleared.
    const fees = [
      { name: "Slujba", amount: 800 },
      { name: "Cor", amount: 250.5 },
    ];
    const church = await call("venues", "POST", { body: { name: "Biserica", venue_type: "church", fees } });
    expect(church.status).toBe(200);
    expect(church.body).toMatchObject({ venue_type: "church", fees });
    expect(church.body).not.toHaveProperty("price");
    const churchId = String(church.body.id);
    expect((await call("venue", "GET", { params: { id: churchId } })).body).toMatchObject({ fees });
    expect(
      (await call("venue", "PATCH", { params: { id: churchId }, body: { address: "Str. Mare 1" } })).body,
    ).toMatchObject({ fees });
    expect((await call("venue", "PATCH", { params: { id: churchId }, body: { fees: [] } })).body).toMatchObject({
      fees: [],
    });
    expect((await call("venue", "PATCH", { params: { id: churchId }, body: { fees: null } })).body).toMatchObject({
      fees: [],
    });
    for (const bad of [
      [{ name: "Slujba", amount: -5 }],
      [{ name: "", amount: 5 }],
      [{ name: "Slujba" }],
      [{ name: "Slujba", amount: 5, extra: 1 }],
      Array.from({ length: 31 }, (_, index) => ({ name: `Taxa ${index}`, amount: 1 })),
    ]) {
      expect((await call("venue", "PATCH", { params: { id: churchId }, body: { fees: bad } })).status).toBe(422);
    }
    // The old single fee field is gone.
    expect((await call("venue", "PATCH", { params: { id: churchId }, body: { price: 5 } })).status).toBe(422);
    // A restaurant lists no fees.
    expect((await call("venues", "POST", { body: { name: "Restaurant" } })).body).toMatchObject({ fees: [] });
    expect((await call("venue", "GET", { params: { id } })).status).toBe(404);
  });

  it("filters by type and validates the type", async () => {
    await call("attires", "POST", { body: { attire_type: "bride", price: 100 } });
    await call("attires", "POST", { body: { attire_type: "groom" } });
    const brides = await call("attiresByType", "GET", { params: { type: "bride" } });
    expect(brides.body).toHaveLength(1);
    expect((await call("attiresByType", "GET", { params: { type: "dog" } })).status).toBe(422);
  });

  it("bounds pagination", async () => {
    expect((await call("attires", "GET", { query: "limit=0" })).status).toBe(422);
    expect((await call("attires", "GET", { query: "offset=-1" })).status).toBe(422);
    expect((await call("attires", "GET", { query: "limit=1001" })).status).toBe(422);
  });
});
