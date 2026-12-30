/** Where the demo's wedding is held. */
import { dayFromNow } from "../dates";
import { contact, type WeddingWriter } from "./writer";

function addRestaurant({ add, say, paid }: WeddingWriter): void {
  add("venues", {
    name: say("Grădina cu Tei", "The Linden Garden"),
    address: say("Strada Exemplului 10", "10 Example Street"),
    ...contact("gradina"),
    capacity: 120,
    price_menu_standard: 95,
    price_menu_vegetarian: 85,
    price_menu_child: 45,
    price_menu_vendor: 50,
    price_drinks: 22,
    currency: "EUR",
    planned_payments: [{ due_on: dayFromNow(24), amount: 2000, note: say("A doua rată", "Second instalment") }],
    due_date: dayFromNow(118),
    payments: paid([75, 1500, "EUR"]),
    notes: say("Terasa acoperită e inclusă în preț.", "The covered terrace is included in the price."),
  });
}

function addCeremonyPlaces({ add, say, paid }: WeddingWriter): void {
  add("venues", {
    name: say("Biserica din Deal", "The Church on the Hill"),
    venue_type: "church",
    address: say("Strada Exemplului 3", "3 Example Street"),
    fees: [
      { name: say("Cununia", "The ceremony"), amount: 600 },
      { name: say("Corul", "The choir"), amount: 400 },
    ],
  });
  add("venues", {
    name: say("Casa Căsătoriilor", "The Registry Office"),
    venue_type: "city_hall",
    address: say("Piața Exemplului 1", "1 Example Square"),
    fees: [{ name: say("Oficierea la sfârșit de săptămână", "Weekend ceremony"), amount: 300 }],
    payments: paid([12, 300]),
  });
}

/** A second restaurant to compare with the one picked. */
function addOtherRestaurant({ add, say }: WeddingWriter): void {
  add("venues", {
    name: say("Conacul de pe Lac", "The Lake Manor"),
    address: say("Strada Exemplului 25", "25 Example Street"),
    ...contact("conacul"),
    capacity: 150,
    price_menu_standard: 110,
    price_menu_vegetarian: 100,
    price_menu_child: 55,
    price_menu_vendor: 60,
    price_drinks: 25,
    currency: "EUR",
  });
}

export function addVenues(writer: WeddingWriter): void {
  addRestaurant(writer);
  addCeremonyPlaces(writer);
  addOtherRestaurant(writer);
}
