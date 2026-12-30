/** The menu around every planner page: who sees which links, and which one is current. */
import { describe, expect, it } from "vitest";

import { buildMenu, currentItem, shownGroups, shownItems } from "@/features/planner/model/navigation";

const menu = buildMenu();
const EDITOR = { isAdmin: false, seesBudget: true, noWedding: false };
const shownTo = (who: Partial<typeof EDITOR>) =>
  shownGroups(menu.groups, { ...EDITOR, ...who }).flatMap((group) => group.items.map((item) => item.href));

describe("the menu", () => {
  it("shows the members page to admins only", () => {
    expect(shownTo({ isAdmin: true })).toContain("/members");
    expect(shownTo({ isAdmin: false })).not.toContain("/members");
  });

  it("shows the budget only to who may see it, in the menu and in the bar on phones", () => {
    expect(shownTo({ seesBudget: true })).toContain("/expenses");
    expect(shownTo({ seesBudget: false })).not.toContain("/expenses");
    const tabs = shownItems(menu.tabs, { ...EDITOR, seesBudget: false }).map((item) => item.href);
    expect(tabs).toEqual(["/dashboard", "/guests", "/seating"]);
  });

  it("leaves only the account's page while no wedding is open", () => {
    expect(shownTo({ isAdmin: true, noWedding: true })).toEqual(["/settings"]);
    expect(shownGroups(menu.groups, { isAdmin: true, seesBudget: true, noWedding: true })).toHaveLength(1);
  });

  it("marks the link of the open page, and of the pages under it", () => {
    expect(currentItem(menu, "/guests")?.href).toBe("/guests");
    expect(currentItem(menu, "/weddings/new")?.href).toBe("/weddings");
    expect(currentItem(menu, "/guests-old")).toBeUndefined();
  });
});
