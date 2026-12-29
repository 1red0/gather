/** The overview endpoint returns every planning list in one response. */
import { beforeEach, describe, expect, it } from "vitest";

import { call, cookieJar } from "../support/api";
import { routeNamed } from "../support/routes";
import { signIn } from "../support/accounts";

beforeEach(signIn);

describe("overview", () => {
  it("matches what the separate list endpoints return", async () => {
    const table = await call("tables", "POST", { body: { table_type: "guests" } });
    expect(table.status).toBe(200);
    const guest = await call("guests", "POST", {
      body: { name: "Ana", guest_type: "friend", guest_side: "bride", menu_type: "standard", table_id: table.body.id },
    });
    expect(guest.status).toBe(200);
    await call("venues", "POST", { body: { name: "Lake house", price_drinks: 120 } });
    await call("tasks", "POST", { body: { title: "Book the band" } });

    const { status, body } = await call("overview", "GET");
    expect(status).toBe(200);
    expect(Object.keys(body).sort()).toEqual([
      "attires",
      "decorations",
      "entertainments",
      "guests",
      "other-expenses",
      "photo-videos",
      "tables",
      "tasks",
      "venues",
    ]);
    expect(body.guests).toEqual((await call("guests", "GET", { query: "limit=1000" })).body);
    expect(body.tables).toEqual((await call("tables", "GET", { query: "limit=1000" })).body);
    expect(body.venues).toEqual((await call("venues", "GET", { query: "limit=1000" })).body);
    expect(body.tasks).toEqual((await call("tasks", "GET", { query: "limit=1000" })).body);
    expect(body.tasks[0]).toMatchObject({ title: "Book the band", done: false });
    expect(body.tables[0]).toMatchObject({ occupied: 1 });
  });

  it("requires a signed-in user and reports server time", async () => {
    const signedIn = await (
      await routeNamed("overview")
    ).GET!(new Request("http://test.local/api"), { params: Promise.resolve({}) });
    expect(signedIn.headers.get("server-timing")).toMatch(/^app;desc="Server";dur=\d+(\.\d+)?$/);

    cookieJar.clear();
    expect((await call("overview", "GET")).status).toBe(401);
  });
});
