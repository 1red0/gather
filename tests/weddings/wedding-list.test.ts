/** The Weddings page: whose each one is, how many one may own, and how long until the day. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { countdown, groupWeddings, reachedLimit } from "@/features/weddings/model/wedding-list";
import type { Wedding } from "@/shared/domain/weddings";

const wedding = (id: number, more: Partial<Wedding> = {}): Wedding => ({
  id,
  name: `Nunta ${id}`,
  date: null,
  palette: "green",
  role: "admin",
  mine: false,
  member: true,
  owner: "ana",
  can_delete: false,
  cancelled_at: null,
  offered_to: null,
  offered_to_me: false,
  ...more,
});
const ids = (weddings: Wedding[]) => weddings.map(({ id }) => id);

beforeEach(() => vi.useFakeTimers({ now: new Date("2026-06-10T12:00:00") }));
afterEach(() => vi.useRealTimers());

it("groups the weddings by whose they are, the open one first", () => {
  const all = [wedding(1, { mine: true }), wedding(2, { mine: true }), wedding(3), wedding(4, { member: false })];
  const { mine, shared, others } = groupWeddings(all, "", 2);
  expect([ids(mine), ids(shared), ids(others)]).toEqual([[2, 1], [3], [4]]);
  expect(ids(groupWeddings(all, "nunta 1", 2).mine)).toEqual([1]);
});

it("counts only one's own weddings towards the limit", () => {
  const own = { limit: 2, contact_email: null };
  expect(reachedLimit([wedding(1, { mine: true }), wedding(2)], own)).toBeNull();
  expect(reachedLimit([wedding(1, { mine: true }), wedding(2, { mine: true })], own)).toBe(own);
  expect(reachedLimit([wedding(1, { mine: true })], null)).toBeNull();
});

it("counts down to the day and is silent afterwards", () => {
  expect(countdown("2026-06-10")).toBe("Astăzi");
  expect(countdown("2026-06-30")).toBe("Peste 20 de zile");
  expect(countdown("2026-06-09")).toBeNull();
});
