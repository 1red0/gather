/**
 * Venue types (restaurant, church, City Hall), the church and City Hall
 * ceremonies on the event, who attends them, and what invitations show.
 */
import { expect } from "vitest";
import { call } from "../support/api";
import { type Rec } from "../support/guests";

export async function addVenue(body: Record<string, unknown>): Promise<Rec> {
  const result = await call("venues", "POST", { body });
  expect(result.status, JSON.stringify(result.body)).toBe(200);
  return result.body;
}
export const setCeremony = (ceremony: string, guestIds: number[]) =>
  call("ceremonyGuests", "PUT", { body: { ceremony, guest_ids: guestIds } });
export const EVENT = {
  event_date: "2027-09-11",
  event_time: "17:00",
  venue_id: null,
  church_venue_id: null,
  church_date: null,
  church_time: null,
  city_hall_venue_id: null,
  city_hall_date: null,
  city_hall_time: null,
};
