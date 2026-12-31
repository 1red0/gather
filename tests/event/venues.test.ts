/** Venue types (restaurant, church, City Hall), and picking the event's venues. */
import { beforeEach, describe, expect, it } from "vitest";
import { call, refusedWith } from "../support/api";
import { signIn } from "../support/accounts";
import { addVenue, EVENT } from "./ceremonies";

beforeEach(signIn);

describe("picking the event's venues", () => {
  const pick = (body: Record<string, unknown>) => call("event", "PATCH", { body });

  it("changes only the venue given, so two people can change the event at once", async () => {
    const church = await addVenue({ name: "St. Nicholas", venue_type: "church" });
    const hall = await addVenue({ name: "Grand Ballroom" });
    await call("event", "PUT", { body: { ...EVENT, church_venue_id: church.id, church_time: "15:00" } });
    const picked = await pick({ venue_id: hall.id });
    expect(picked.status, JSON.stringify(picked.body)).toBe(200);
    expect(picked.body).toMatchObject({
      event_date: "2027-09-11",
      event_time: "17:00",
      venue_id: hall.id,
      church: { venue_id: church.id, time: "15:00" },
    });
    expect((await pick({ church_venue_id: null })).body).toMatchObject({
      venue_id: hall.id,
      church: { venue_id: null, time: "15:00" },
    });
  });

  it("works before anything is known about the event", async () => {
    const church = await addVenue({ name: "St. Nicholas", venue_type: "church" });
    expect((await pick({ church_venue_id: church.id })).body).toMatchObject({
      event_date: null,
      venue_id: null,
      church: { venue_id: church.id },
    });
  });

  it("takes a restaurant for a ceremony too, but no church for the civil one or the party", async () => {
    const hall = await addVenue({ name: "Grand Ballroom" });
    const church = await addVenue({ name: "St. Nicholas", venue_type: "church" });
    const both = await pick({ venue_id: hall.id, city_hall_venue_id: hall.id, church_venue_id: hall.id });
    expect(both.body).toMatchObject({
      venue_id: hall.id,
      church: { venue_id: hall.id, location_name: "Grand Ballroom" },
      city_hall: { venue_id: hall.id },
    });
    expect((await pick({ city_hall_venue_id: church.id })).body).toMatchObject(refusedWith("cityHallNeeded"));
  });

  it("refuses a venue of another type, one that isn't there, and an empty change", async () => {
    const church = await addVenue({ name: "St. Nicholas", venue_type: "church" });
    for (const body of [{ venue_id: church.id }, { venue_id: 9999 }, {}, { event_date: "2027-01-01" }])
      expect((await pick(body)).status, JSON.stringify(body)).toBe(422);
  });
});

describe("venue types", () => {
  it("defaults venues to a restaurant and accepts church and City Hall", async () => {
    expect((await addVenue({ name: "Grand Ballroom" })).venue_type).toBe("restaurant");
    expect((await addVenue({ name: "St. Nicholas", venue_type: "church" })).venue_type).toBe("church");
    const hall = await addVenue({ name: "Primăria Brașov", venue_type: "city_hall" });
    expect(hall.venue_type).toBe("city_hall");
    expect((await call("venues", "POST", { body: { name: "Barn", venue_type: "barn" } })).status).toBe(422);

    // Editing other fields keeps the type (no default on update).
    const edited = await call("venue", "PATCH", {
      params: { id: String(hall.id) },
      body: { address: "Bd. Eroilor 8" },
    });
    expect(edited.body).toMatchObject({ venue_type: "city_hall", address: "Bd. Eroilor 8" });
    const retyped = await call("venue", "PATCH", { params: { id: String(hall.id) }, body: { venue_type: "church" } });
    expect(retyped.body.venue_type).toBe("church");
  });

  it("keeps the type of a venue the event uses", async () => {
    const church = await addVenue({ name: "St. Nicholas", venue_type: "church" });
    await call("event", "PUT", { body: { ...EVENT, church_venue_id: church.id } });
    const blocked = await call("venue", "PATCH", {
      params: { id: String(church.id) },
      body: { venue_type: "restaurant" },
    });
    expect(blocked.status).toBe(409);
    // Same type, or other fields: fine.
    expect(
      (
        await call("venue", "PATCH", {
          params: { id: String(church.id) },
          body: { venue_type: "church", name: "Sf. Nicolae" },
        })
      ).status,
    ).toBe(200);
  });
});
