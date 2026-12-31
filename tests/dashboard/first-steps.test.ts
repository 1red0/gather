/** The first steps of a new wedding: read from the plan, so nobody ticks them. */
import { beforeEach, describe, expect, it } from "vitest";

import { signIn } from "../support/accounts";
import { at, ok } from "../support/api";
import { addGuest } from "../support/guests";

const steps = () => ok("firstSteps", "GET");

beforeEach(signIn);

describe("the first steps", () => {
  it("tick themselves off as the plan fills up", async () => {
    expect(await steps()).toEqual({ done: [], hidden: false });
    await ok("venues", "POST", { body: { name: "Moara Verde", venue_type: "restaurant" } });
    await ok("tasks", "POST", { body: { title: "Call the florist" } });
    await ok("event", "PUT", { body: { event_date: "2099-06-12", event_time: null, venue_id: null } });
    expect((await steps()).done).toEqual(["date", "restaurant", "tasks"]);

    const { id } = await addGuest({ name: "Ana" });
    expect((await steps()).done).toContain("guests");
    await ok("rsvpLink", "POST", at(id));
    expect((await steps()).done).toContain("invitation");
    await ok("invites", "POST", { body: { role: "editor", receipts: "none", budget: "see", name: null } });
    expect((await steps()).done).toHaveLength(6);
  });

  it("don't count the couple as guests", async () => {
    const couple = {
      guest_type: "bride",
      guest_side: "none",
      plus_one: true,
      partner: { name: "Mihai", menu_type: "standard" },
    };
    await addGuest({ name: "Ana", ...couple });
    expect((await steps()).done).not.toContain("guests");
  });

  it("are hidden for everyone in the wedding, until that is undone", async () => {
    const { change_id } = await ok("firstSteps", "PUT", { body: { hidden: true } });
    expect((await steps()).hidden).toBe(true);
    await ok("undo", "POST", at(change_id));
    expect((await steps()).hidden).toBe(false);
  });
});
