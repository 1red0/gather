/** The menu around every planner page: who sees which links, and which one is current. */
import { describe, expect, it } from "vitest";

import { buildMenu, currentItem, shownGroups } from "@/features/planner/model/navigation";

const menu = buildMenu();
const shownTo = (who: { isAdmin: boolean; noWedding: boolean }) =>
  shownGroups(menu.groups, who).flatMap((group) => group.items.map((item) => item.href));

describe("the menu", () => {
  it("shows the members page to admins only", () => {
    expect(shownTo({ isAdmin: true, noWedding: false })).toContain("/members");
    expect(shownTo({ isAdmin: false, noWedding: false })).not.toContain("/members");
  });

  it("leaves only the account's page while no wedding is open", () => {
    expect(shownTo({ isAdmin: true, noWedding: true })).toEqual(["/settings"]);
    expect(shownGroups(menu.groups, { isAdmin: true, noWedding: true })).toHaveLength(1);
  });

  it("marks the link of the open page, and of the pages under it", () => {
    expect(currentItem(menu, "/guests")?.href).toBe("/guests");
    expect(currentItem(menu, "/weddings/new")?.href).toBe("/weddings");
    expect(currentItem(menu, "/guests-old")).toBeUndefined();
  });
});
