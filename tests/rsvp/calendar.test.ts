/** A place on an invitation as a calendar file, and the phone for questions. */
import { beforeEach, describe, expect, it } from "vitest";

import { toIcs } from "@/server/ics";

import { signIn } from "../support/accounts";
import { call, cookieJar } from "../support/api";
import { addGuest, openLink } from "../support/guests";

beforeEach(signIn);

async function linkOf(guestId: unknown): Promise<string> {
  const { body } = await call("rsvpLink", "POST", { params: { id: String(guestId) } });
  return body.token as string;
}

const linesOf = (file: string) => file.replaceAll("\r\n ", "").split("\r\n");

describe("a place for a guest's calendar", () => {
  it("has the hour in Romania, the address and the couple's names", async () => {
    const venue = await call("venues", "POST", {
      body: { name: "Casa; cu nuci", venue_type: "restaurant", address: "Str. Lungă 1, Cluj" },
    });
    await call("event", "PUT", {
      body: { event_date: "2027-07-10", event_time: "18:30", venue_id: venue.body.id, church_time: "16:00" },
    });
    await call("invitation", "PUT", { body: { design: "wreath", names: "Ana & Mihai", message: null } });
    const guest = await addGuest({ name: "Radu", attends_church: true });
    const token = await linkOf(guest.id);
    cookieJar.clear();

    const party = await call("publicRsvpCalendar", "GET", {
      params: { token },
      query: "place=restaurant&lang=ro",
    });
    expect(party.status).toBe(200);
    const lines = linesOf(String(party.body));
    expect(lines).toContain("SUMMARY:Nunta Ana & Mihai · Petrecerea");
    // Summer time: three hours ahead of UTC.
    expect(lines).toContain("DTSTART:20270710T153000Z");
    expect(lines).toContain(String.raw`LOCATION:Casa\; cu nuci\, Str. Lungă 1\, Cluj`);

    const church = await call("publicRsvpCalendar", "GET", { params: { token }, query: "place=church" });
    expect(linesOf(String(church.body))).toContain("SUMMARY:The wedding of Ana & Mihai · Religious ceremony");
    // They aren't invited to City Hall.
    expect((await call("publicRsvpCalendar", "GET", { params: { token }, query: "place=city_hall" })).status).toBe(404);
  });

  it("needs a link that is valid, and a day", async () => {
    const token = await linkOf((await addGuest({ name: "Radu" })).id);
    cookieJar.clear();
    for (const one of [token, "x".repeat(22)])
      expect((await call("publicRsvpCalendar", "GET", { params: { token: one } })).status).toBe(404);
  });
});

describe("a calendar file", () => {
  it("knows winter time, whole days and long lines", () => {
    const title = "Ședință ".repeat(20).trim();
    const file = toIcs([
      { uid: "a", title, date: "2027-01-31", time: "09:15", hours: 2 },
      { uid: "b", title: "Zi", date: "2027-12-31" },
    ]);
    for (const line of file.split("\r\n")) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
    const lines = linesOf(file);
    expect(lines).toEqual(expect.arrayContaining(["DTSTART:20270131T071500Z", "DTEND:20270131T091500Z"]));
    expect(lines).toEqual(expect.arrayContaining(["DTSTART;VALUE=DATE:20271231", "DTEND;VALUE=DATE:20280101"]));
    expect(lines).toContain(`SUMMARY:${title}`);
  });
});

describe("the phone for guests' questions", () => {
  it("is on every link once it is written, without changing the invitation", async () => {
    const token = await linkOf((await addGuest({ name: "Radu" })).id);
    expect(await openLink(token)).toMatchObject({ questions_phone: null });
    const saved = await call("invitationContact", "PUT", { body: { phone: "0722 000 111" } });
    expect(saved.body).toEqual({ phone: "0722 000 111", change_id: expect.any(Number) });
    expect(await openLink(token)).toMatchObject({ questions_phone: "0722 000 111", card: null });
    expect((await call("invitation", "GET")).body).toMatchObject({ phone: "0722 000 111", design: null });
    expect((await call("invitationContact", "PUT", { body: { phone: "sună-mă" } })).status).toBe(422);
    await call("invitationContact", "PUT", { body: { phone: null } });
    expect(await openLink(token)).toMatchObject({ questions_phone: null });
  });
});
