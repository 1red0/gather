import { describe, expect, it } from "vitest";

import {
  halfExtentOf,
  isSame,
  keptInside,
  nudged,
  reshapedTable,
  turnedTable,
} from "@/features/seating/model/room/items";
import { featureLabel, tableDrawing } from "@/features/seating/model/room/labels";
import { featureChanges, itemSizeIn, roomSizeIn } from "@/features/seating/model/room/sizes";
import type { PlanFeature, PlanTable } from "@/features/seating/model/room/types";
import { openingZoom, planView } from "@/features/seating/model/room/view";
import { tableNear } from "@/features/seating/model/room/walk";
import { readView } from "@/features/seating/hooks/last-view";
import { itemAt } from "@/shared/item-at";

const room = { width: 20, length: 14 };
const walls = { left: 0, top: 0, right: 20, bottom: 14 };
const desk = { width: 1000, screenHeight: 900, phone: false };
const view = planView(walls, room, 1, desk);
const table = (more: Partial<PlanTable> = {}): PlanTable => ({ id: 1, table_type: "guests", capacity: 10, ...more });
const bar: PlanFeature = { id: 5, kind: "bar", label: null, x: 3, y: 1, width: 4, length: 1, rotation: 0 };

describe("the room plan on the screen", () => {
  it("fits the box and the screen's height, and grows with the zoom", () => {
    expect(view.pixels.width).toBeLessThanOrEqual(1000);
    expect(view.pixels.height).toBeCloseTo(900 * 0.62);
    // Zoomed in, the margin for the size labels takes fewer metres.
    expect(planView(walls, room, 2, desk).pxPerMetre).toBeGreaterThanOrEqual(view.pxPerMetre * 2 - 0.001);
    expect(planView(walls, room, 1, { ...desk, width: 300 }).pixels.width).toBe(300);
    expect(planView(walls, { width: 80, length: 14 }, 1, desk).gridStep).toBe(5);
  });

  it("fills the height it is given, and opens on a phone where a finger can hit a table", () => {
    expect(planView(walls, room, 1, { ...desk, filled: 300 }).pixels.height).toBeCloseTo(300);
    const phone = { width: 340, screenHeight: 700, phone: true };
    const zoom = openingZoom(walls, room, phone, true);
    expect(planView(walls, room, zoom, phone).pxPerMetre * 1.8).toBeGreaterThan(40);
    expect(openingZoom(walls, room, phone, false)).toBe(1);
    expect(openingZoom(walls, room, desk, true)).toBe(1);
  });

  it("finds the table a finger just missed", () => {
    const stops = [
      { type: "table" as const, id: 1, at: { x: 2, y: 2 } },
      { type: "table" as const, id: 2, at: { x: 6, y: 2 } },
      { type: "feature" as const, id: 3, at: { x: 4, y: 2 } },
    ];
    const near = (x: number) => tableNear({ x, y: 2 }, stops, () => ({ x: 1, y: 1 }), 0.8)?.id;
    expect(near(3.6)).toBe(1);
    expect(near(4.4)).toBe(2);
    expect(near(4)).toBeUndefined();
  });

  it("remembers how the page was looked at, and reads what older versions stored", () => {
    expect(readView("plan")).toEqual({ view: "plan", tab: "guests" });
    expect(readView("list")).toEqual({ view: "list", tab: "guests" });
    expect(readView(null)).toEqual({ view: "list", tab: "guests" });
    const last = { view: "plan", tab: "tables", zoom: 2, spot: { x: 3, y: 4 } };
    expect(readView(JSON.stringify(last))).toEqual(last);
    expect(readView('{"view":"map","zoom":"big","spot":{"x":1}}')).toEqual({ view: "list", tab: "guests" });
  });

  it("cuts a long name short, and writes none on a wall or an item too thin for it", () => {
    expect(featureLabel(bar, "Bar", 0.2)?.text).toBe("Bar");
    expect(featureLabel(bar, "The groom's favourite whisky corner", 0.5)?.text).toMatch(/^The.*…$/);
    expect(featureLabel({ ...bar, kind: "wall" }, "Wall", 0.2)).toBeNull();
    expect(featureLabel({ ...bar, length: 0.1 }, "Bar", 0.2)).toBeNull();
    expect(featureLabel({ ...bar, width: 1, length: 4 }, "Bar", 0.2)?.sideways).toBe(true);
  });

  it("draws a table as big as it is, with a number that can be read and its chairs around it", () => {
    const texts = { number: "12", count: "3/10" };
    const near = tableDrawing(table(), texts, view);
    expect(near).toMatchObject({ shape: "round", width: 1.8, showsCount: true });
    const far = tableDrawing(table(), texts, { ...view, minLabel: 2, pxPerMetre: 5 });
    expect(far).toMatchObject({ width: 1.8, textSize: 2 });
    expect(far.showsCount).toBe(false);
    expect(Math.hypot(itemAt(far.chairs, 0).x, itemAt(far.chairs, 0).y)).toBeGreaterThan(far.width / 2);
    // A turned long table leaves only its depth for upright text.
    const long = table({ plan_shape: "long" });
    expect(tableDrawing(long, texts, view).showsCount).toBe(true);
    expect(tableDrawing({ ...long, plan_rotation: 90 }, texts, view).showsCount).toBe(false);
  });
});

describe("moving things on the plan", () => {
  it("nudges with the arrow keys, a metre at a time with Shift", () => {
    expect(nudged({ key: "ArrowRight", shiftKey: false }, { x: 1.234, y: 2.345 })).toEqual({ x: 1.3, y: 2.345 });
    expect(nudged({ key: "ArrowUp", shiftKey: true }, { x: 1, y: 2 })).toEqual({ x: 1, y: 1 });
    expect(nudged({ key: "a", shiftKey: false }, { x: 1, y: 2 })).toBeNull();
  });

  it("keeps what is turned, reshaped or resized inside the room", () => {
    const long = table({ plan_shape: "long" });
    const turned = turnedTable(long, { x: 2.2, y: 1.1 }, -90, room);
    expect(turned.rotation).toBe(270);
    expect(turned.y).toBeGreaterThan(1.1);
    expect(reshapedTable(table(), { x: 1.5, y: 5 }, "long", room)).toMatchObject({ shape: "long", y: 5 });
    expect(keptInside(bar, { width: 8 }, room)).toEqual({ width: 8, x: 4 });
    expect(keptInside(bar, { width: 2 }, room)).toEqual({ width: 2 });
  });

  it("knows which item is which", () => {
    expect(isSame({ type: "table", id: 5 }, { type: "feature", id: 5 })).toBe(false);
    expect(isSame({ type: "table", id: 5 }, { type: "table", id: 5 })).toBe(true);
    expect(halfExtentOf({ type: "feature", id: 5 }, [], [bar])).toEqual({ x: 2, y: 0.5 });
    expect(halfExtentOf({ type: "table", id: 5 }, [], [bar])).toEqual({ x: 0, y: 0 });
  });
});

it("reads sizes typed with a comma, within their limits", () => {
  expect(roomSizeIn({ width: "12,5", length: "8" })).toEqual({ width: 12.5, length: 8 });
  expect(roomSizeIn({ width: "2", length: "8" })).toBeNull();
  expect(roomSizeIn({ width: "abc", length: "8" })).toBeNull();
  expect(itemSizeIn({ width: "21", length: "1" }, room)).toBeNull();
  expect(featureChanges(bar, " ", { width: 4, length: 1 })).toEqual({});
  expect(featureChanges(bar, "Whisky", { width: 5, length: 1 })).toEqual({ label: "Whisky", width: 5 });
  expect(featureChanges({ ...bar, label: "Whisky" }, "", null)).toEqual({ label: null });
});
