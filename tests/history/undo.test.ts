/** The change history, and undoing what is in it. */
import { beforeEach, describe, expect, it } from "vitest";
import { undoSummary } from "@/shared/domain/undo-summary";
import { itemAt } from "@/shared/item-at";
import { call } from "../support/api";
import { TEST_USER, signIn } from "../support/accounts";
import { addGuest } from "../support/guests";
import { history } from "../support/history";

beforeEach(signIn);

describe("change history", () => {
  it("records who changed what, and undoes a delete", async () => {
    const created = await call("attires", "POST", {
      body: { attire_type: "bride", description: "Dress", price: 3000 },
    });
    const id = String(created.body.id);
    await call("attire", "PATCH", { params: { id }, body: { price: 3500 } });
    await call("attire", "DELETE", { params: { id } });

    const entries = await history();
    expect(entries.map((entry) => entry.summary)).toEqual([
      'Deleted attire "Dress"',
      'Edited attire "Dress"',
      'Added attire "Dress"',
    ]);
    expect(entries[0]).toMatchObject({ actor: TEST_USER.username, action: "delete", entity: "attires" });

    const undone = await call("undo", "POST", { params: { id: String(itemAt(entries, 0).id) } });
    expect(undone.status).toBe(200);
    expect(undone.body.undone_at).toEqual(expect.any(Number));
    const restored = await call("attire", "GET", { params: { id } });
    expect(restored.body).toMatchObject({ description: "Dress", price: 3500 });
    expect(itemAt(await history(), 0).summary).toBe('Undid: Deleted attire "Dress"');

    // Already undone.
    expect((await call("undo", "POST", { params: { id: String(itemAt(entries, 0).id) } })).status).toBe(409);
    // The edit can be undone too, back to the first price.
    expect((await call("undo", "POST", { params: { id: String(itemAt(entries, 1).id) } })).status).toBe(200);
    expect((await call("attire", "GET", { params: { id } })).body.price).toBe(3000);
    // A new attire created after the restore gets a fresh ID.
    const next = await call("attires", "POST", { body: { attire_type: "groom" } });
    expect(next.status).toBe(200);
    expect(next.body.id).toBeGreaterThan(Number(id));
  });

  it("refuses to undo a change that was edited again afterwards", async () => {
    const created = await call("attires", "POST", { body: { attire_type: "bride", price: 10 } });
    const id = String(created.body.id);
    await call("attire", "PATCH", { params: { id }, body: { price: 20 } });
    await call("attire", "PATCH", { params: { id }, body: { price: 30 } });
    const entries = await history();
    const [latest, earlier] = [itemAt(entries, 0), itemAt(entries, 1)];
    expect((await call("undo", "POST", { params: { id: String(earlier.id) } })).status).toBe(409);
    expect((await call("undo", "POST", { params: { id: String(latest.id) } })).status).toBe(200);
    expect((await call("undo", "POST", { params: { id: String(earlier.id) } })).status).toBe(200);
    expect((await call("attire", "GET", { params: { id } })).body.price).toBe(10);
  });

  it("forgets a deleted guest and their plus-one, and can't bring them back", async () => {
    const guest = await addGuest({ name: "Dan", plus_one: true, partner: { name: "Ioana", menu_type: "vegetarian" } });
    await call("guest", "DELETE", { params: { id: String(guest.id) } });
    expect((await call("guests", "GET")).body).toHaveLength(0);

    const entries = await history();
    expect(entries.map((entry) => entry.summary)).toEqual(["Deleted 2 guests"]);
    expect(JSON.stringify(entries)).not.toMatch(/Dan|Ioana/);
    expect((await call("undo", "POST", { params: { id: String(itemAt(entries, 0).id) } })).status).toBe(409);
  });

  it("re-seats guests when a deleted table is restored", async () => {
    const table = await call("tables", "POST", { body: { table_type: "guests" } });
    const guest = await addGuest({ name: "Mara", table_id: table.body.id });
    await call("table", "DELETE", { params: { id: String(table.body.id) } });
    expect((await call("guest", "GET", { params: { id: String(guest.id) } })).body.table_id).toBeNull();

    const deletion = itemAt(await history(), 0);
    expect(deletion.summary).toContain("1 guest unseated");
    expect((await call("undo", "POST", { params: { id: String(deletion.id) } })).status).toBe(200);
    expect((await call("guest", "GET", { params: { id: String(guest.id) } })).body.table_id).toBe(table.body.id);
  });

  it("does not record edits that change nothing", async () => {
    const created = await call("attires", "POST", { body: { attire_type: "bride", price: 10 } });
    await call("attire", "PATCH", { params: { id: String(created.body.id) }, body: { price: 10 } });
    expect(await history()).toHaveLength(1);
  });
});

describe("undo summaries", () => {
  it("say Redid when an undo is undone, without stacking prefixes", () => {
    expect(undoSummary('Deleted attire "Dress"')).toBe('Undid: Deleted attire "Dress"');
    expect(undoSummary('Undid: Deleted attire "Dress"')).toBe('Redid: Deleted attire "Dress"');
    expect(undoSummary('Redid: Deleted attire "Dress"')).toBe('Undid: Deleted attire "Dress"');
  });
});
