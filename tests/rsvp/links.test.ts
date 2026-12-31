/** RSVP links: what a guest sees, may answer, and what stops a wrong link. */
import { beforeEach, describe, expect, it } from "vitest";
import { call, cookieJar } from "../support/api";
import { TEST_USER, signIn } from "../support/accounts";
import { addGuest, answerLink, getGuest, openLink } from "../support/guests";
import { history } from "../support/history";

beforeEach(signIn);

describe("RSVP links", () => {
  it("counts as sent once it was sent, not when it was made, for both who share it", async () => {
    const guest = await addGuest({ name: "Radu", plus_one: true, partner: { name: "Elena", menu_type: "standard" } });
    const both = [guest.id, guest.partner_id as number];
    const sent = async () => Promise.all(both.map(async (id) => (await getGuest(id)).rsvp_sent));
    const params = { id: String(guest.id) };
    await call("rsvpLink", "POST", { params });
    expect(await sent()).toEqual([false, false]);
    expect((await call("rsvpLink", "PUT", { params })).body).toEqual({ ok: true });
    expect(await sent()).toEqual([true, true]);
    expect((await call("rsvpLink", "PUT", { params: { id: "99999" } })).status).toBe(404);
  });

  it("lets a guest answer for themselves and their plus-one without an account", async () => {
    const guest = await addGuest({ name: "Radu", plus_one: true, partner: { name: "Elena", menu_type: "standard" } });
    const partnerId = guest.partner_id as number;
    const link = await call("rsvpLink", "POST", { params: { id: String(partnerId) } });
    expect(link.body.token).toMatch(/^[A-Za-z0-9_-]{22}$/);
    // Same invitation, same link, whichever partner asks.
    expect((await call("rsvpLink", "POST", { params: { id: String(guest.id) } })).body.token).toBe(link.body.token);

    cookieJar.clear(); // Signed out, like a guest's phone.
    const token = link.body.token as string;
    const invitation = await call("publicRsvp", "GET", { params: { token } });
    expect(invitation.status).toBe(200);
    // A to Z, whoever of the two holds the link.
    expect(invitation.body.guests.map((row: { name: string }) => row.name)).toEqual(["Elena", "Radu"]);
    expect(invitation.body.guests[0]).not.toHaveProperty("phone");

    const answer = await call("publicRsvp", "POST", {
      params: { token },
      body: { status: "yes", menus: { [String(partnerId)]: "vegetarian" } },
    });
    expect(answer.status).toBe(200);
    expect(answer.body.responded_at).toEqual(expect.any(Number));
    expect(answer.body.guests).toEqual([
      expect.objectContaining({ name: "Elena", rsvp_status: "yes", menu_type: "vegetarian" }),
      expect.objectContaining({ name: "Radu", rsvp_status: "yes", menu_type: "standard" }),
    ]);

    const login = await call("login", "POST", { body: TEST_USER });
    expect(login.status).toBe(200);
    const [entry] = await history();
    expect(entry).toMatchObject({ actor: "RSVP link", summary: "Radu replied through their RSVP link: will attend" });
  });

  it("marks an answer set by hand as a reply too, and clears it back at pending", async () => {
    const guest = await addGuest({ name: "Ana", plus_one: true, partner: { name: "Mihai", menu_type: "standard" } });
    const id = String(guest.id);
    expect(guest.rsvp_responded_at).toBeNull();

    const answered = await call("guestRsvp", "PATCH", { params: { id }, body: { status: "no" } });
    expect(answered.status).toBe(200);
    expect(answered.body.rsvp_responded_at).toEqual(expect.any(Number));
    const partner = await call("guest", "GET", { params: { id: String(guest.partner_id) } });
    expect(partner.body).toMatchObject({ rsvp_status: "no", rsvp_responded_at: expect.any(Number) });

    // On their link it isn't taken for their own answer, until they give one.
    const { token } = (await call("rsvpLink", "POST", { params: { id } })).body as { token: string };
    expect(await openLink(token)).toMatchObject({ answered: true, answered_by_couple: true });
    expect((await answerLink(token, { status: "no" })).body).toMatchObject({ answered_by_couple: false });
    await call("guestRsvp", "PATCH", { params: { id }, body: { status: "yes" } });
    expect(await openLink(token)).toMatchObject({ answered_by_couple: true });
    await call("guestRsvp", "PATCH", { params: { id }, body: { status: "no" } });
    answered.body = await getGuest(guest.id);

    // Saving the same answer again keeps the original reply time.
    const again = await call("guestRsvp", "PATCH", { params: { id }, body: { status: "no" } });
    expect(again.body.rsvp_responded_at).toBe(answered.body.rsvp_responded_at);

    const reset = await call("guestRsvp", "PATCH", { params: { id }, body: { status: "pending" } });
    expect(reset.body.rsvp_responded_at).toBeNull();
  });

  it("shows the event's date, time and venue on the link, before and after answering", async () => {
    const noCeremony = {
      venue_id: null,
      date: null,
      time: null,
      location_name: null,
      location_address: null,
      location_url: null,
    };
    expect((await call("event", "GET")).body).toEqual({
      event_date: null,
      event_time: null,
      venue_id: null,
      location_name: null,
      location_address: null,
      location_url: null,
      church: noCeremony,
      city_hall: noCeremony,
    });
    // The place is a venue, with its own map link.
    expect((await call("venues", "POST", { body: { name: "Hall", map_url: "javascript:alert(1)" } })).status).toBe(422);
    const venue = await call("venues", "POST", {
      body: { name: "Grand Ballroom", address: "Str. Florilor 1, Brașov", map_url: "https://maps.app.goo.gl/abc123" },
    });
    expect(venue.body.map_url).toBe("https://maps.app.goo.gl/abc123");
    const venueId = venue.body.id as number;

    const details = { event_date: "2027-09-11", event_time: "17:00", venue_id: venueId };
    expect((await call("event", "PUT", { body: { ...details, venue_id: 9999 } })).status).toBe(422);
    expect((await call("event", "PUT", { body: { ...details, event_time: "5pm" } })).status).toBe(422);
    expect((await call("event", "PUT", { body: { ...details, location_name: "x" } })).status).toBe(422);
    const expected = {
      ...details,
      location_name: "Grand Ballroom",
      location_address: "Str. Florilor 1, Brașov",
      location_url: "https://maps.app.goo.gl/abc123",
      church: noCeremony,
      city_hall: noCeremony,
    };
    const saved = await call("event", "PUT", { body: details });
    expect(saved.status).toBe(200);
    expect(saved.body).toEqual(expected);
    // Saving again updates the same single row.
    const moved = await call("event", "PUT", { body: { ...details, event_time: "18:30" } });
    expect(moved.body.event_time).toBe("18:30");
    expect((await history()).slice(0, 2).map((entry) => entry.summary)).toEqual([
      "Edited the event details",
      "Edited the event details",
    ]);

    // Editing the venue changes what guests see.
    await call("venue", "PATCH", { params: { id: String(venueId) }, body: { address: "Str. Lalelelor 2, Brașov" } });

    const guest = await addGuest({ name: "Ioana" });
    const { token } = (await call("rsvpLink", "POST", { params: { id: String(guest.id) } })).body as { token: string };
    cookieJar.clear();
    const before = await call("publicRsvp", "GET", { params: { token } });
    // Guests get the place itself, not the planner's venue id.
    const shown = { ...expected } as Partial<typeof expected>;
    delete shown.venue_id;
    delete shown.church;
    delete shown.city_hall;
    expect(before.body.event).toEqual({ ...shown, event_time: "18:30", location_address: "Str. Lalelelor 2, Brașov" });
    const after = await call("publicRsvp", "POST", { params: { token }, body: { status: "yes", menus: {} } });
    expect(after.body.event.location_url).toBe("https://maps.app.goo.gl/abc123");
    // Signed out, the planner's own event endpoint stays private.
    expect((await call("event", "GET")).status).toBe(401);

    // Deleting the venue leaves the date and time, without a place.
    await call("login", "POST", { body: TEST_USER });
    expect((await call("venue", "DELETE", { params: { id: String(venueId) } })).status).toBe(200);
    expect((await call("event", "GET")).body).toMatchObject({
      event_time: "18:30",
      venue_id: null,
      location_name: null,
    });
  });

  it("takes answers on the link until 30 days before the event", async () => {
    const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
    const guest = await addGuest({ name: "Dan", plus_one: true, partner: { name: "Maria", menu_type: "standard" } });
    const { token } = (await call("rsvpLink", "POST", { params: { id: String(guest.id) } })).body as { token: string };
    const open = async () => (await call("publicRsvp", "GET", { params: { token } })).body;
    const answer = (status: string) => call("publicRsvp", "POST", { params: { token }, body: { status, menus: {} } });

    // No event date: no deadline.
    expect(await open()).toMatchObject({ answered: false, change_deadline: null, can_change: true });

    await call("event", "PUT", { body: { event_date: inDays(60), event_time: null, venue_id: null } });
    expect((await answer("yes")).status).toBe(200);
    const answered = await open();
    expect(answered).toMatchObject({ answered: true, can_change: true, change_deadline: inDays(30) });
    expect((await answer("no")).body).toMatchObject({
      answered: true,
      guests: [{ rsvp_status: "no" }, { rsvp_status: "no" }],
    });

    // Within 30 days of the event the answer is kept.
    await call("event", "PUT", { body: { event_date: inDays(10), event_time: null, venue_id: null } });
    expect(await open()).toMatchObject({ answered: true, can_change: false });
    const late = await answer("yes");
    expect(late.status).toBe(409);
    expect((await open()).guests[0].rsvp_status).toBe("no");

    // Someone who never answered can't answer late either; the couple still can.
    const other = await addGuest({ name: "Late Larry" });
    const otherToken = (await call("rsvpLink", "POST", { params: { id: String(other.id) } })).body.token as string;
    expect((await call("publicRsvp", "GET", { params: { token: otherToken } })).body).toMatchObject({
      answered: false,
      can_change: false,
    });
    const tooLate = await call("publicRsvp", "POST", {
      params: { token: otherToken },
      body: { status: "yes", menus: {} },
    });
    expect(tooLate.status).toBe(409);
    expect(tooLate.body.detail).toMatch(/date to answer here has passed/);
    expect((await call("publicRsvp", "GET", { params: { token: otherToken } })).body.guests[0].rsvp_status).toBe(
      "pending",
    );
    expect(
      (await call("guestRsvp", "PATCH", { params: { id: String(other.id) }, body: { status: "yes" } })).status,
    ).toBe(200);
    expect((await call("publicRsvp", "GET", { params: { token: otherToken } })).body).toMatchObject({
      answered: true,
      can_change: false,
    });
  });

  it("gives no RSVP link to the bride, groom or godparents", async () => {
    const table = await call("tables", "POST", { body: { table_type: "wedding_party" } });
    expect(table.status).toBe(200);
    const bride = await addGuest({
      name: "Maria",
      guest_type: "bride",
      guest_side: "none",
      plus_one: true,
      partner: { name: "Andrei", menu_type: "standard" },
    });
    const godparent = await addGuest({ name: "Nas", guest_type: "godparent", guest_side: "both" });
    for (const id of [bride.id, bride.partner_id as number, godparent.id]) {
      const link = await call("rsvpLink", "POST", { params: { id: String(id) } });
      expect(link.status).toBe(422);
      expect(link.body.detail).toBe("The bride, groom and godparents don't need an RSVP link");
    }
    const linked = await call("guests", "GET");
    const holders = (linked.body as Array<{ rsvp_token?: string | null }>).filter((guest) => guest.rsvp_token);
    expect(holders).toEqual([]);

    // A link made before the guest became a godparent stops working.
    const friend = await addGuest({ name: "Vlad" });
    const { token } = (await call("rsvpLink", "POST", { params: { id: String(friend.id) } })).body as { token: string };
    expect((await call("publicRsvp", "GET", { params: { token } })).status).toBe(200);
    const withLink = ((await call("guests", "GET")).body as Array<{ name: string; rsvp_token?: string | null }>).filter(
      (guest) => guest.rsvp_token,
    );
    expect(withLink.map((guest) => guest.name)).toEqual(["Vlad"]);
    const promoted = await call("guest", "PATCH", {
      params: { id: String(friend.id) },
      body: { guest_type: "godparent", guest_side: "both", table_id: table.body.id },
    });
    expect(promoted.status).toBe(200);
    expect((await call("publicRsvp", "GET", { params: { token } })).status).toBe(404);
    expect((await call("publicRsvp", "POST", { params: { token }, body: { status: "no", menus: {} } })).status).toBe(
      404,
    );
    expect((await call("guest", "GET", { params: { id: String(friend.id) } })).body.rsvp_status).toBe("yes");
  });

  it("rejects unknown links and slows down guessing", async () => {
    cookieJar.clear();
    const headers = { "x-forwarded-for": "203.0.113.7" };
    expect((await call("publicRsvp", "GET", { params: { token: "short" }, headers })).status).toBe(404);
    for (let attempt = 1; attempt < 30; attempt++) {
      await call("publicRsvp", "GET", { params: { token: "A".repeat(22) }, headers });
    }
    const blocked = await call("publicRsvp", "GET", { params: { token: "A".repeat(22) }, headers });
    expect(blocked.status).toBe(429);
    // Another network is not affected.
    expect(
      (
        await call("publicRsvp", "GET", {
          params: { token: "A".repeat(22) },
          headers: { "x-forwarded-for": "198.51.100.1" },
        })
      ).status,
    ).toBe(404);
  });
});
