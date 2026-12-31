/** The church and City Hall ceremonies, and who attends them. */
import { beforeEach, describe, expect, it } from "vitest";
import { call, cookieJar } from "../support/api";
import { signIn } from "../support/accounts";
import { type Rec, addGuest, getGuest, patchGuest } from "../support/guests";
import { addVenue, setCeremony, EVENT } from "./ceremonies";
import { itemAt } from "@/shared/item-at";

beforeEach(signIn);

describe("event ceremonies", () => {
  it("stores a church and a City Hall ceremony, each with a venue of its type", async () => {
    const restaurant = await addVenue({ name: "Grand Ballroom", address: "Str. Florilor 1" });
    const church = await addVenue({
      name: "St. Nicholas",
      venue_type: "church",
      map_url: "https://maps.app.goo.gl/church",
    });
    const hall = await addVenue({ name: "Primăria Brașov", venue_type: "city_hall", address: "Bd. Eroilor 8" });

    const details = {
      ...EVENT,
      venue_id: restaurant.id,
      church_venue_id: church.id,
      church_time: "14:00",
      city_hall_venue_id: hall.id,
      city_hall_date: "2027-09-04",
      city_hall_time: "11:30",
    };
    // A church is only for the religious ceremony, a City Hall only for the civil one.
    expect((await call("event", "PUT", { body: { ...details, venue_id: church.id } })).status).toBe(422);
    expect((await call("event", "PUT", { body: { ...details, church_venue_id: hall.id } })).status).toBe(422);
    expect((await call("event", "PUT", { body: { ...details, city_hall_venue_id: church.id } })).status).toBe(422);
    expect((await call("event", "PUT", { body: { ...details, church_venue_id: 9999 } })).status).toBe(422);
    expect((await call("event", "PUT", { body: { ...details, church_time: "2pm" } })).status).toBe(422);
    expect((await call("event", "PUT", { body: { ...details, city_hall_date: "4 Sept" } })).status).toBe(422);

    const saved = await call("event", "PUT", { body: details });
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({
      venue_id: restaurant.id,
      location_name: "Grand Ballroom",
      church: {
        venue_id: church.id,
        date: null,
        time: "14:00",
        location_name: "St. Nicholas",
        location_url: "https://maps.app.goo.gl/church",
      },
      city_hall: {
        venue_id: hall.id,
        date: "2027-09-04",
        time: "11:30",
        location_name: "Primăria Brașov",
        location_address: "Bd. Eroilor 8",
      },
    });
    expect((await call("event", "GET")).body).toEqual(saved.body);

    // Leaving the ceremony fields out of the PUT clears them (whole replace).
    const cleared = await call("event", "PUT", { body: { event_date: "2027-09-11", venue_id: restaurant.id } });
    expect(cleared.body.church).toMatchObject({ venue_id: null, time: null, location_name: null });

    // A deleted venue drops out of the ceremony.
    await call("event", "PUT", { body: details });
    await call("venue", "DELETE", { params: { id: String(hall.id) } });
    expect((await call("event", "GET")).body.city_hall).toMatchObject({
      venue_id: null,
      date: "2027-09-04",
      location_name: null,
    });
  });
});

describe("who attends which ceremony", () => {
  it("starts friends at the restaurant only and the couple and godparents at both ceremonies", async () => {
    await call("tables", "POST", { body: { table_type: "wedding_party" } });
    const friend = await addGuest({ name: "Ioana" });
    expect(friend).toMatchObject({ attends_church: false, attends_city_hall: false });

    const groom = await addGuest({
      name: "Andrei",
      guest_type: "groom",
      guest_side: "none",
      plus_one: true,
      partner: { name: "Maria", menu_type: "standard" },
    });
    expect(groom).toMatchObject({ attends_church: true, attends_city_hall: true });
    expect(await getGuest(groom.partner_id as number)).toMatchObject({
      guest_type: "bride",
      attends_church: true,
      attends_city_hall: true,
    });

    const godparent = await addGuest({ name: "Nașul", guest_type: "godparent" });
    expect(godparent).toMatchObject({ attends_church: true, attends_city_hall: true });
    // Neither the couple nor godparents can be left out of a ceremony.
    expect((await patchGuest(godparent.id, { attends_city_hall: false })).body).toMatchObject({
      attends_church: true,
      attends_city_hall: true,
    });
    expect((await patchGuest(groom.id, { attends_church: false })).body.attends_church).toBe(true);
    expect((await addGuest({ name: "Nașa", guest_type: "godparent", attends_church: false })).attends_church).toBe(
      true,
    );
    // Nor through the Event page lists.
    await setCeremony("church", []);
    await setCeremony("city_hall", []);
    for (const id of [godparent.id, groom.id])
      expect(await getGuest(id)).toMatchObject({ attends_church: true, attends_city_hall: true });
    // A friend who becomes a godparent is ticked for both.
    await call("tables", "POST", { body: { table_type: "guests" } });
    const friend2 = await addGuest({ name: "Radu" });
    expect((await patchGuest(friend2.id, { guest_type: "godparent" })).body).toMatchObject({
      attends_church: true,
      attends_city_hall: true,
    });
  });

  it("brings a plus-one along to every ceremony their guest attends, and back", async () => {
    const dan = await addGuest({
      name: "Dan",
      attends_church: true,
      plus_one: true,
      partner: { name: "Ana", menu_type: "vegetarian" },
    });
    const ana = await getGuest(dan.partner_id as number);
    expect(dan).toMatchObject({ attends_church: true, attends_city_hall: false });
    expect(ana).toMatchObject({ attends_church: true, attends_city_hall: false });

    // Changing either one changes both.
    await patchGuest(dan.id, { attends_city_hall: true, attends_church: false });
    expect(await getGuest(dan.id)).toMatchObject({ attends_church: false, attends_city_hall: true });
    expect(await getGuest(ana.id)).toMatchObject({ attends_church: false, attends_city_hall: true });
    await patchGuest(ana.id, { attends_church: true });
    expect(await getGuest(dan.id)).toMatchObject({ attends_church: true, attends_city_hall: true });
    await patchGuest(ana.id, { attends_city_hall: false, attends_church: false });
    expect(await getGuest(dan.id)).toMatchObject({ attends_church: false, attends_city_hall: false });
    // Other edits leave the ceremonies alone.
    await patchGuest(dan.id, { attends_city_hall: true });
    await patchGuest(dan.id, { name: "Dan P." });
    expect(await getGuest(ana.id)).toMatchObject({ attends_city_hall: true });
    expect((await patchGuest(dan.id, { attends_church: null })).status).toBe(422);
    expect((await patchGuest(dan.id, { attends_church: "yes" })).status).toBe(422);

    // A plus-one added later takes the guest's choice.
    const solo = await addGuest({ name: "Vlad", attends_city_hall: true });
    const paired = await call("guestPartner", "PATCH", {
      params: { id: String(solo.id) },
      body: { new_partner: { name: "Irina", menu_type: "standard" } },
    });
    expect(paired.status).toBe(200);
    expect(await getGuest(paired.body.partner_id)).toMatchObject({
      name: "Irina",
      attends_city_hall: true,
      attends_church: false,
    });

    // Pairing two guests already on the list ticks both for what either had.
    const mihai = await addGuest({ name: "Mihai", attends_church: true });
    const oana = await addGuest({ name: "Oana", attends_city_hall: true });
    expect(
      (await call("guestPartner", "PATCH", { params: { id: String(mihai.id) }, body: { partner_guest_id: oana.id } }))
        .status,
    ).toBe(200);
    expect(await getGuest(mihai.id)).toMatchObject({ attends_church: true, attends_city_hall: true });
    expect(await getGuest(oana.id)).toMatchObject({ attends_church: true, attends_city_hall: true });
    // Unpaired, each keeps their ticks and is edited alone again.
    expect((await call("guestPartner", "DELETE", { params: { id: String(mihai.id) } })).status).toBe(200);
    await patchGuest(mihai.id, { attends_church: false });
    expect(await getGuest(oana.id)).toMatchObject({ attends_church: true });
  });

  it("ticks exactly the chosen guests for a ceremony, keeps the couple, and can be undone", async () => {
    await call("tables", "POST", { body: { table_type: "wedding_party" } });
    const bride = await addGuest({
      name: "Maria",
      guest_type: "bride",
      guest_side: "none",
      plus_one: true,
      partner: { name: "Andrei", menu_type: "standard" },
    });
    const a = await addGuest({ name: "A" });
    const b = await addGuest({ name: "B", attends_church: true });
    const c = await addGuest({ name: "C" });

    const result = await setCeremony("church", [a.id, c.id]);
    expect(result.status).toBe(200);
    const ids = (result.body as Rec[]).map((guest) => guest.id).sort((x, y) => x - y);
    expect(ids).toEqual([bride.id, bride.partner_id, a.id, c.id].sort((x, y) => Number(x) - Number(y)));
    expect(await getGuest(b.id)).toMatchObject({ attends_church: false });
    expect(await getGuest(a.id)).toMatchObject({ attends_church: true, attends_city_hall: false });

    const entries = (await call("history", "GET", { query: "limit=5" })).body as Array<{ id: number; summary: string }>;
    expect(itemAt(entries, 0).summary).toBe("Invited 4 guests to the church ceremony");

    // Nothing changes: no history entry.
    await setCeremony("church", [a.id, c.id]);
    expect(itemAt((await call("history", "GET", { query: "limit=5" })).body as Array<{ id: number }>, 0).id).toBe(
      itemAt(entries, 0).id,
    );

    // Undo brings back the previous list.
    expect((await call("undo", "POST", { params: { id: String(itemAt(entries, 0).id) } })).status).toBe(200);
    expect(await getGuest(b.id)).toMatchObject({ attends_church: true });
    expect(await getGuest(a.id)).toMatchObject({ attends_church: false });

    await setCeremony("city_hall", [b.id]);
    expect(await getGuest(b.id)).toMatchObject({ attends_church: true, attends_city_hall: true });
    expect(
      itemAt((await call("history", "GET", { query: "limit=1" })).body as Array<{ summary: string }>, 0).summary,
    ).toBe("Invited 3 guests to the City Hall ceremony");

    // Listing either half of a pair brings the other along.
    const dan = await addGuest({ name: "Dan", plus_one: true, partner: { name: "Ana", menu_type: "standard" } });
    await setCeremony("city_hall", [b.id, dan.partner_id as number]);
    expect(await getGuest(dan.id)).toMatchObject({ attends_city_hall: true });
    await setCeremony("city_hall", [b.id, dan.id]);
    expect(await getGuest(dan.partner_id as number)).toMatchObject({ attends_city_hall: true });
    await setCeremony("city_hall", [b.id]);
    expect(await getGuest(dan.id)).toMatchObject({ attends_city_hall: false });
    expect(await getGuest(dan.partner_id as number)).toMatchObject({ attends_city_hall: false });

    expect((await setCeremony("city_hall", [9999])).status).toBe(422);
    expect((await setCeremony("restaurant", [a.id])).status).toBe(422);
    expect(
      (await call("ceremonyGuests", "PUT", { body: { ceremony: "church", guest_ids: [a.id], extra: 1 } })).status,
    ).toBe(422);
    cookieJar.clear();
    expect((await setCeremony("church", [])).status).toBe(401);
  });

  it("adds the ceremonies to the guest list CSV", async () => {
    await addGuest({ name: "Ioana", attends_city_hall: true });
    const csv = (await call("exportGuests", "GET")).body as string;
    expect(csv).toContain("Ioana,friend,bride,Awaiting reply,standard,,,Invited (no answer yet),,,");
  });
});
