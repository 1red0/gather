/** What an RSVP link says about where and when. */
import { beforeEach, describe, expect, it } from "vitest";
import { call, cookieJar } from "../support/api";
import { signIn } from "../support/accounts";
import { type Rec, addGuest, getGuest, patchGuest } from "../support/guests";
import { addVenue, setCeremony, EVENT } from "./ceremonies";

beforeEach(signIn);

describe("the invitation", () => {
  async function setUp() {
    const restaurant = await addVenue({ name: "Grand Ballroom", address: "Str. Florilor 1" });
    const church = await addVenue({ name: "St. Nicholas", venue_type: "church", address: "Piața Sfatului" });
    const hall = await addVenue({
      name: "Primăria Brașov",
      venue_type: "city_hall",
      map_url: "https://maps.app.goo.gl/hall",
    });
    await call("event", "PUT", {
      body: {
        ...EVENT,
        venue_id: restaurant.id,
        church_venue_id: church.id,
        church_time: "14:00",
        city_hall_venue_id: hall.id,
        city_hall_date: "2027-09-04",
        city_hall_time: "11:30",
      },
    });
  }

  async function open(guestId: number) {
    const { token } = (await call("rsvpLink", "POST", { params: { id: String(guestId) } })).body as { token: string };
    const jar = new Map(cookieJar);
    cookieJar.clear();
    const invitation = await call("publicRsvp", "GET", { params: { token } });
    for (const [key, value] of jar) cookieJar.set(key, value);
    expect(invitation.status).toBe(200);
    return invitation.body as { places: Array<Record<string, unknown>>; event: Record<string, unknown> };
  }

  it("shows only the restaurant to guests who attend no ceremony", async () => {
    await setUp();
    const guest = await addGuest({ name: "Ioana" });
    const invitation = await open(guest.id);
    expect(invitation.places).toEqual([
      {
        kind: "restaurant",
        date: "2027-09-11",
        time: "17:00",
        location_name: "Grand Ballroom",
        location_address: "Str. Florilor 1",
        location_url: null,
      },
    ]);
  });

  it("shows City Hall and the church, in the order of the day, to the guests invited there", async () => {
    await setUp();
    const guest = await addGuest({ name: "Dan", plus_one: true, partner: { name: "Ana", menu_type: "standard" } });
    // Only the plus-one is invited to City Hall: the shared invitation shows it.
    await patchGuest(guest.partner_id as number, { attends_city_hall: true });
    await patchGuest(guest.id, { attends_church: true });
    const invitation = await open(guest.id);
    expect(invitation.places.map((place) => place.kind)).toEqual(["city_hall", "church", "restaurant"]);
    expect(invitation.places[0]).toEqual({
      kind: "city_hall",
      date: "2027-09-04",
      time: "11:30",
      location_name: "Primăria Brașov",
      location_address: null,
      location_url: "https://maps.app.goo.gl/hall",
    });
    // The church has no date of its own: it is on the event date.
    expect(invitation.places[1]).toMatchObject({
      kind: "church",
      date: "2027-09-11",
      time: "14:00",
      location_name: "St. Nicholas",
    });
    // Guests never get the planner's venue ids.
    expect(JSON.stringify(invitation)).not.toContain("venue_id");
  });

  async function answer(guestId: number, body: Record<string, unknown>) {
    const { token } = (await call("rsvpLink", "POST", { params: { id: String(guestId) } })).body as { token: string };
    const jar = new Map(cookieJar);
    cookieJar.clear();
    const result = await call("publicRsvp", "POST", { params: { token }, body: { menus: {}, ...body } });
    for (const [key, value] of jar) cookieJar.set(key, value);
    return result;
  }

  it("lets guests answer each place on its own", async () => {
    await setUp();
    const dan = await addGuest({
      name: "Dan",
      attends_church: true,
      attends_city_hall: true,
      plus_one: true,
      partner: { name: "Ana", menu_type: "standard" },
    });
    expect((await open(dan.id)) as unknown).toMatchObject({ ceremony_answers: { church: null, city_hall: null } });

    // Church yes, City Hall no, party no.
    const result = await answer(dan.id, { status: "no", ceremonies: { church: "yes", city_hall: "no" } });
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({
      answered: true,
      ceremony_answers: { church: "yes", city_hall: "no" },
      guests: [{ rsvp_status: "no" }, { rsvp_status: "no" }],
    });
    for (const id of [dan.id, dan.partner_id as number]) {
      expect(await getGuest(id)).toMatchObject({ rsvp_status: "no", church_answer: "yes", city_hall_answer: "no" });
    }
    // The opposite: party yes, ceremonies no.
    await answer(dan.id, { status: "yes", ceremonies: { church: "no", city_hall: "no" } });
    expect(await getGuest(dan.id)).toMatchObject({ rsvp_status: "yes", church_answer: "no", city_hall_answer: "no" });
    // Left out, a ceremony takes the party's answer (older clients).
    await answer(dan.id, { status: "yes" });
    expect(await getGuest(dan.id)).toMatchObject({ church_answer: "yes", city_hall_answer: "yes" });
    expect((await answer(dan.id, { status: "yes", ceremonies: { church: "maybe" } })).status).toBe(422);
    expect((await answer(dan.id, { status: "yes", ceremonies: { restaurant: "yes" } })).status).toBe(422);

    // Unticked from a ceremony, the answer goes too.
    await patchGuest(dan.id, { attends_church: false });
    expect(await getGuest(dan.partner_id as number)).toMatchObject({
      attends_church: false,
      church_answer: null,
      city_hall_answer: "yes",
    });
    await setCeremony("city_hall", []);
    expect(await getGuest(dan.id)).toMatchObject({ city_hall_answer: null });

    const csv = (await call("exportGuests", "GET")).body as string;
    expect(csv).toContain("Dan,friend,bride,Yes,standard,,,,Ana");
  });

  it("keeps ceremony answers in step when the planner changes the RSVP by hand", async () => {
    await setUp();
    const setRsvp = (id: number, status: string) =>
      call("guestRsvp", "PATCH", { params: { id: String(id) }, body: { status } });
    const dan = await addGuest({
      name: "Dan",
      attends_church: true,
      plus_one: true,
      partner: { name: "Ana", menu_type: "standard" },
    });
    const ana = dan.partner_id as number;
    await answer(dan.id, { status: "yes", ceremonies: { church: "yes" } });
    expect(await getGuest(ana)).toMatchObject({ church_answer: "yes" });

    // Back to "awaiting reply": the church no longer shows them as confirmed.
    expect((await setRsvp(dan.id, "pending")).status).toBe(200);
    for (const id of [dan.id, ana])
      expect(await getGuest(id)).toMatchObject({ rsvp_status: "pending", church_answer: null, city_hall_answer: null });
    // Yes / no by hand covers the ceremonies they are invited to, and no others.
    await setRsvp(dan.id, "no");
    expect(await getGuest(ana)).toMatchObject({ church_answer: "no", city_hall_answer: null });
    await setRsvp(ana, "yes");
    expect(await getGuest(dan.id)).toMatchObject({ church_answer: "yes", city_hall_answer: null });
    // The Event page list returns the answers with the guests.
    const listed = (await setCeremony("church", [dan.id])).body as Rec[];
    expect(listed.find((guest) => guest.id === ana)).toMatchObject({ church_answer: "yes" });
  });

  it("ignores ceremony answers for a ceremony the guest is not invited to", async () => {
    await setUp();
    const ioana = await addGuest({ name: "Ioana", attends_church: true });
    const result = await answer(ioana.id, { status: "yes", ceremonies: { church: "no", city_hall: "yes" } });
    expect(result.body.ceremony_answers).toEqual({ church: "no" });
    expect(await getGuest(ioana.id)).toMatchObject({ church_answer: "no", city_hall_answer: null });
  });

  it("leaves out a ceremony that is not set up yet", async () => {
    await call("event", "PUT", { body: { ...EVENT } });
    const guest = await addGuest({ name: "Ioana", attends_church: true, attends_city_hall: true });
    expect((await open(guest.id)).places.map((place) => place.kind)).toEqual(["restaurant"]);
  });
});
