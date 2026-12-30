/** The room plan: the room's size and what is in it besides the tables, with its history and undo. */
import { beforeEach, describe, expect, it } from "vitest";
import { translateSummary } from "@/features/history/model/history-text";
import { setCurrentLang } from "@/shared/i18n";
import { itemAt } from "@/shared/item-at";
import { call } from "../support/api";
import { signIn } from "../support/accounts";
import { history, undo } from "../support/history";

beforeEach(signIn);

describe("room plan API", () => {
  it("starts with a default room, saves its size and undoes it", async () => {
    expect((await call("room", "GET")).body).toEqual({ width: 20, length: 14, saved: false, features: [] });

    const saved = await call("room", "PUT", { body: { width: 24.5, length: 16 } });
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ width: 24.5, length: 16, saved: true, change_id: expect.any(Number) });
    expect(itemAt(await history(), 0).summary).toBe("Set the room size to 24.5 × 16 m");

    // Saving the same size again records nothing.
    expect((await call("room", "PUT", { body: { width: 24.5, length: 16 } })).body.change_id).toBeNull();

    const resized = await call("room", "PUT", { body: { width: 30, length: 18 } });
    expect((await undo(resized.body.change_id)).status).toBe(200);
    expect((await call("room", "GET")).body).toMatchObject({ width: 24.5, length: 16 });
    expect((await undo(saved.body.change_id)).status).toBe(200);
    expect((await call("room", "GET")).body).toMatchObject({ width: 20, length: 14, saved: false });
  });

  it("moves a door with its wall and brings tables inside, as one change that is undone together", async () => {
    await call("room", "PUT", { body: { width: 20, length: 14 } });
    const door = (
      await call("roomFeatures", "POST", { body: { kind: "entrance", x: 10, y: 13.8, width: 2, length: 0.4 } })
    ).body.feature;
    const table = (await call("tables", "POST", { body: { table_type: "guests", capacity: 10 } })).body;
    await call("roomTables", "PUT", { body: { tables: [{ id: table.id, x: 18, y: 12 }] } });
    const spots = async () => {
      const { plan_x, plan_y } = (await call("table", "GET", { params: { id: String(table.id) } })).body;
      return { door: itemAt((await call("room", "GET")).body.features as Array<{ y: number }>, 0).y, plan_x, plan_y };
    };

    const resized = await call("room", "PUT", { body: { width: 15, length: 10 } });
    expect(resized.body.features).toEqual([{ ...door, y: 9.8 }]);
    expect(await spots()).toEqual({ door: 9.8, plan_x: 13.53, plan_y: 8.53 });
    expect((await undo(resized.body.change_id)).status).toBe(200);
    expect(await spots()).toEqual({ door: 13.8, plan_x: 18, plan_y: 12 });
  });

  it("saves the room an item was put in, only while none is saved", async () => {
    const add = (width: number) =>
      call("roomFeatures", "POST", {
        body: { kind: "bar", x: 5, y: 5, width: 4, length: 1, room: { width, length: 16 } },
      });
    const first = await add(24);
    expect(first.body.room).toEqual({ width: 24, length: 16 });
    expect((await add(30)).body.room).toEqual({ width: 24, length: 16 });
    expect((await undo(first.body.change_id)).status).toBe(200);
    expect((await call("room", "GET")).body).toMatchObject({ saved: false });
  });

  it("refuses rooms that are too small, too big or not numbers", async () => {
    for (const body of [
      { width: 2, length: 10 },
      { width: 10, length: 201 },
      { width: "10", length: 10 },
      { width: 10 },
      { width: 10, length: 10, height: 3 },
    ]) {
      expect((await call("room", "PUT", { body })).status, JSON.stringify(body)).toBe(422);
    }
  });

  it("adds, moves, edits and deletes room items, with undo", async () => {
    const added = await call("roomFeatures", "POST", {
      body: { kind: "dance_floor", x: 10, y: 7, width: 6, length: 5 },
    });
    expect(added.status).toBe(200);
    const feature = added.body.feature;
    expect(feature).toMatchObject({ kind: "dance_floor", label: null, x: 10, y: 7, width: 6, length: 5, rotation: 0 });
    expect(itemAt(await history(), 0).summary).toBe("Added room item dance_floor");
    expect((await call("room", "GET")).body.features).toEqual([feature]);

    const id = String(feature.id);
    await call("roomFeature", "PATCH", { params: { id }, body: { x: 12, y: 8 } });
    expect(itemAt(await history(), 0).summary).toBe("Moved room item dance_floor");
    const edited = await call("roomFeature", "PATCH", {
      params: { id },
      body: { label: "  Ring  ", rotation: 450, kind: "stage" },
    });
    expect(edited.body.feature).toMatchObject({ label: "Ring", rotation: 90, kind: "stage", x: 12 });
    expect(itemAt(await history(), 0).summary).toBe("Edited room item dance_floor");

    const removed = await call("roomFeature", "DELETE", { params: { id } });
    expect(itemAt(await history(), 0).summary).toBe('Deleted room item stage "Ring"');
    expect((await call("room", "GET")).body.features).toEqual([]);
    expect((await undo(removed.body.change_id)).status).toBe(200);
    expect((await call("room", "GET")).body.features).toEqual([
      expect.objectContaining({ id: feature.id, label: "Ring" }),
    ]);

    // An empty label clears it.
    expect((await call("roomFeature", "PATCH", { params: { id }, body: { label: "" } })).body.feature.label).toBeNull();
  });

  it("adds thin walls and the other room items", async () => {
    // A wall is thin (down to 0.1 m) and has no name of its own.
    const wall = await call("roomFeatures", "POST", { body: { kind: "wall", x: 5, y: 5, width: 4, length: 0.1 } });
    expect(wall.status).toBe(200);
    expect(wall.body.feature).toMatchObject({ kind: "wall", label: null, width: 4, length: 0.1 });
    for (const kind of ["candy_bar", "salt_bar", "gentlemens_corner"]) {
      expect(
        (await call("roomFeatures", "POST", { body: { kind, x: 10, y: 10, width: 3, length: 1 } })).status,
        kind,
      ).toBe(200);
    }
  });

  it("checks room items", async () => {
    const bad = [
      { kind: "pool", x: 1, y: 1, width: 2, length: 2 },
      { kind: "bar", x: 1, y: 1, width: 0.05, length: 2 },
      { kind: "bar", x: 1, y: 1, width: 2 },
      { kind: "bar", x: 1, y: 1, width: 2, length: 2, label: "x".repeat(61) },
      { kind: "bar", x: 1, y: 1, width: 2, length: 2, colour: "red" },
    ];
    for (const body of bad)
      expect((await call("roomFeatures", "POST", { body })).status, JSON.stringify(body)).toBe(422);
    expect((await call("roomFeature", "PATCH", { params: { id: "999" }, body: { x: 2 } })).status).toBe(404);
    expect((await call("roomFeature", "DELETE", { params: { id: "999" } })).status).toBe(404);
  });
});

describe("room plan history in Romanian", () => {
  it("translates the summaries", () => {
    setCurrentLang("ro");
    try {
      expect(translateSummary("Locked table 3 on the room plan")).toBe("Masa 3 a fost blocată pe planul sălii");
      expect(translateSummary("Unlocked table 3 on the room plan")).toBe("Masa 3 a fost deblocată pe planul sălii");
      expect(translateSummary("Moved table 3 (Familia) on the room plan")).toBe(
        "Masa 3 (Familia) a fost mutată pe planul sălii",
      );
      expect(translateSummary("Added room item dance_floor")).toBe("Ring de dans: adăugat pe planul sălii");
      expect(translateSummary('Deleted room item other "Fântână"')).toBe("Fântână: scos de pe planul sălii");
      expect(translateSummary("Added room item wall")).toBe("Perete: adăugat pe planul sălii");
      expect(translateSummary("Undid: Arranged 12 tables on the room plan")).toMatch(
        /Au fost aranjate 12 mese pe planul sălii$/,
      );
    } finally {
      setCurrentLang("en");
    }
  });
});
