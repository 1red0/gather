/**
 * Made-up wedding data the end-to-end tests start with. No real data is
 * ever used: e2e/prepare-db.ts creates the guests below in a fresh database,
 * and e2e/seed.setup.ts adds the rest through the API.
 */

/** Plain guests, created with the database (e2e/prepare-db.ts). */
export const MOCK_GUESTS = [
  { name: "Ioana Exemplu", guest_type: "family", guest_side: "bride", menu_type: "vegetarian", rsvp_status: "yes" },
  { name: "Mihai Exemplu", guest_type: "friend", guest_side: "groom", menu_type: "standard" },
  { name: "Elena Fictiv", guest_type: "friend", guest_side: "both", menu_type: "standard", rsvp_status: "no" },
] as const;

export const MOCK_COUPLE = { bride: "Maria Mireasa", groom: "Andrei Mirele" };
export const MOCK_GODPARENTS = { first: "Ana Nașa", second: "Radu Nașul" };
export const MOCK_TABLE = "Masa prietenilor";

export const MOCK_VENUES = {
  restaurant: {
    name: "Restaurant Exemplu",
    venue_type: "restaurant",
    address: "Strada Exemplu 1, Iași",
    price_menu_standard: 300,
    price_menu_vegetarian: 280,
    price_menu_child: 150,
    price_drinks: 100,
    drinks_price_mode: "fixed_per_person",
  },
  church: { name: "Biserica Exemplu", venue_type: "church", fees: [{ name: "Taxa de cununie", amount: 500 }] },
  cityHall: { name: "Primăria Exemplu", venue_type: "city_hall", fees: [{ name: "Taxa de oficiere", amount: 200 }] },
};

export const MOCK_VENDORS: Array<[endpoint: string, body: Record<string, unknown>]> = [
  [
    "/api/v1/attires",
    {
      attire_type: "bride",
      description: "Rochie exemplu",
      price: 4000,
      payments: [{ paid_on: "2026-12-01", amount: 1000, currency: "RON" }],
    },
  ],
  ["/api/v1/photo-videos", { type: "photo_video", description: "Studio exemplu", price: 6000 }],
  ["/api/v1/other-expenses", { name: "Verighete exemplu", price: 2500 }],
  ["/api/v1/tasks", { title: "Confirmă formația exemplu", due_date: "2027-01-10" }],
];

/** A date this many days from now, as YYYY-MM-DD. */
export function daysFromNow(days: number): string {
  const date = new Date(Date.now() + days * 86_400_000);
  return date.toISOString().slice(0, 10);
}
