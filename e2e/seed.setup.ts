import { expect, test as setup, type APIRequestContext } from "@playwright/test";

import { STORAGE_STATE } from "../playwright.config";
import { MOCK_COUPLE, MOCK_GODPARENTS, MOCK_TABLE, MOCK_VENDORS, MOCK_VENUES, daysFromNow } from "./mock-data";

async function post(request: APIRequestContext, path: string, data: unknown, method: "post" | "put" = "post") {
  const response = await request[method](path, { data });
  expect(response.ok(), `${path}: ${await response.text()}`).toBeTruthy();
  return response.json();
}

/**
 * Fills the fresh database with a made-up wedding through the API: tables,
 * the couple and godparents, venues and the event, vendors with prices, and
 * who comes to the ceremonies. Runs once, after signing in.
 */
setup.use({ storageState: STORAGE_STATE });

setup("add the mock wedding", async ({ request }) => {
  await post(request, "/api/v1/tables", { table_type: "wedding_party" });
  await post(request, "/api/v1/tables", { table_type: "guests_10", name: MOCK_TABLE });

  await post(request, "/api/v1/guests", {
    name: MOCK_COUPLE.bride,
    guest_type: "bride",
    guest_side: "none",
    menu_type: "standard",
    plus_one: true,
    partner: { name: MOCK_COUPLE.groom, menu_type: "standard" },
  });
  await post(request, "/api/v1/guests", {
    name: MOCK_GODPARENTS.first,
    guest_type: "godparent",
    guest_side: "bride",
    menu_type: "standard",
    plus_one: true,
    partner: { name: MOCK_GODPARENTS.second, menu_type: "vegetarian" },
  });

  const restaurant = await post(request, "/api/v1/venues", MOCK_VENUES.restaurant);
  const church = await post(request, "/api/v1/venues", MOCK_VENUES.church);
  const cityHall = await post(request, "/api/v1/venues", MOCK_VENUES.cityHall);
  const date = daysFromNow(200);
  await post(
    request,
    "/api/v1/event",
    {
      event_date: date,
      event_time: "18:00",
      venue_id: restaurant.id,
      church_venue_id: church.id,
      church_time: "14:00",
      city_hall_venue_id: cityHall.id,
      city_hall_time: "12:00",
    },
    "put",
  );

  for (const [endpoint, body] of MOCK_VENDORS) await post(request, endpoint, body);

  const guests = (await (await request.get("/api/v1/guests?limit=1000")).json()) as Array<{ id: number; name: string }>;
  const ioana = guests.find((guest) => guest.name === "Ioana Exemplu")!;
  await post(request, "/api/v1/event/ceremony-guests", { ceremony: "church", guest_ids: [ioana.id] }, "put");
});
