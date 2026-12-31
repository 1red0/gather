/** The wedding's calendar in a member's own calendar app, through a private link. */
import { beforeEach, describe, expect, it } from "vitest";

import { createUser } from "@/server/auth/new-accounts";
import { getDb } from "@/server/db";

import { addWedding, idOf, signIn, signInAs, TEST_EVENT_ID, TEST_USER } from "../support/accounts";
import { call, cookieJar, refusedWith } from "../support/api";

const params = { id: String(TEST_EVENT_ID) };

async function planned() {
  const venue = await call("venues", "POST", { body: { name: "Casa cu nuci", venue_type: "restaurant" } });
  await call("event", "PUT", { body: { event_date: "2027-07-10", event_time: "18:30", venue_id: venue.body.id } });
  await call("tasks", "POST", { body: { title: "Probă rochie", due_date: "2027-05-02", due_time: "10:00" } });
  await call("tasks", "POST", { body: { title: "Verighete", due_date: "2027-05-03", done: true } });
  await call("otherExpenses", "POST", {
    body: { name: "Invitații", category: "invitations", price: 731, due_date: "2027-04-01" },
  });
}

const makeLink = async () => String((await call("calendarLink", "POST", { params })).body.token);

/** As a calendar app asks for it: with no account. */
async function follow(token: string, lang = "ro") {
  const { status, body } = await call("followedCalendar", "GET", { params: { token }, query: `lang=${lang}` });
  return { status, file: String(body).replaceAll("\r\n ", "") };
}

beforeEach(signIn);

describe("a calendar link", () => {
  it("shows the ceremonies, the tasks left and the payments left, without amounts", async () => {
    await planned();
    const token = await makeLink();
    cookieJar.clear();
    const { status, file } = await follow(token);
    expect(status).toBe(200);
    expect(file).toContain("X-WR-CALNAME:Nunta");
    expect(file).toContain("SUMMARY:Petrecerea la restaurant\r\nLOCATION:Casa cu nuci");
    expect(file).toContain("DTSTART:20270502T070000Z\r\nDTEND:20270502T080000Z\r\nSUMMARY:Probă rochie");
    expect(file).toContain("DTSTART;VALUE=DATE:20270401");
    expect(file).toContain("SUMMARY:Plată de făcut: Invitații");
    expect(file).not.toContain("Verighete");
    expect(file).not.toContain("731");
    expect((await follow(token, "en")).file).toContain("SUMMARY:Wedding party at the restaurant");
  });

  it("is one for each member: a new one stops the one before", async () => {
    expect((await call("calendarLink", "GET", { params })).body).toEqual({ made: false });
    const first = await makeLink();
    const second = await makeLink();
    expect((await call("calendarLink", "GET", { params })).body).toEqual({ made: true });
    expect((await follow(first)).status).toBe(404);
    expect((await follow(second)).status).toBe(200);
    await call("calendarLink", "DELETE", { params });
    expect((await follow(second)).status).toBe(404);
  });

  it("shows no payments to a member who doesn't see the budget, and stops when they are taken out", async () => {
    await planned();
    const db = await getDb();
    await createUser(db, "nasii", TEST_USER.password, { role: "viewer", eventId: TEST_EVENT_ID });
    const user = await idOf("nasii");
    await db.updateTable("event_members").set({ budget: "none" }).where("user_id", "=", user).execute();
    await signInAs("nasii");
    const token = await makeLink();
    const { file } = await follow(token);
    expect(file).toContain("SUMMARY:Probă rochie");
    expect(file).not.toContain("Invitații");

    await db.updateTable("users").set({ blocked_at: Date.now() }).where("id", "=", user).execute();
    expect((await follow(token)).status).toBe(404);
    await db.updateTable("users").set({ blocked_at: null }).where("id", "=", user).execute();
    expect((await follow(token)).status).toBe(200);
    await db.deleteFrom("event_members").where("user_id", "=", user).execute();
    expect((await follow(token)).status).toBe(404);
  });

  it("stops while the wedding is cancelled", async () => {
    const token = await makeLink();
    await call("cancelWedding", "POST", { params });
    expect((await follow(token)).status).toBe(404);
    await call("cancelWedding", "DELETE", { params });
    expect((await follow(token)).status).toBe(200);
  });

  it("is only for the wedding's members, and never shows another wedding", async () => {
    await planned();
    const other = await addWedding("Altă nuntă", "vecina");
    await signInAs("vecina");
    const refused = await call("calendarLink", "POST", { params });
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject(refusedWith("notAMember"));
    const { body } = await call("calendarLink", "POST", { params: { id: String(other) } });
    const { file } = await follow(String(body.token));
    expect(file).toContain("X-WR-CALNAME:Altă nuntă");
    expect(file).not.toContain("BEGIN:VEVENT");
  });
});
