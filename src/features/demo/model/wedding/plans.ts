/** The demo wedding's own details and what is left to do for it. */
import { dayFromNow, demoWeddingDay } from "../dates";
import type { WeddingWriter } from "./writer";

export function addTasks({ add, say }: WeddingWriter): void {
  for (const [ro, en, days, done] of [
    ["Alege meniul cu restaurantul", "Choose the menu with the restaurant", 11, false],
    ["Plătește restul la formație", "Pay the band the rest", -3, false],
    ["Trimite linkurile de invitație", "Send the invitation links", 5, false],
    ["Programează proba de machiaj", "Book the make-up trial", 33, false],
    ["Verifică actele pentru cununia civilă", "Check the papers for the civil ceremony", 61, false],
    ["Alege melodia pentru dansul mirilor", "Pick the song for the first dance", 75, false],
    ["Rezervă restaurantul", "Book the restaurant", -75, true],
    ["Comandă verighetele", "Order the rings", -40, true],
  ] as const)
    add("tasks", { title: say(ro, en), due_date: dayFromNow(days), done });
}

export function addDetails({ add }: WeddingWriter): void {
  add("event_details", {
    event_date: demoWeddingDay(),
    event_time: "18:00",
    venue_id: 1,
    church_venue_id: 2,
    church_date: null,
    church_time: "15:00",
    city_hall_venue_id: 3,
    city_hall_date: null,
    city_hall_time: "12:30",
    palette: "green",
    look: "vine-numbers",
    lettering: "simple",
    material: "smooth",
    invitation_design: "flower-heart",
    invitation_names: "Ana & Mihai",
    invitation_message: null,
    questions_phone: null,
    budget_amount: 90_000,
    budget_currency: "RON",
  });
}
