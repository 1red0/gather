/** The demo wedding's own details and what is left to do for it. */
import { dayFromNow, demoWeddingDay } from "../dates";
import type { WeddingWriter } from "./writer";

export function addTasks({ add, say }: WeddingWriter): void {
  const godparents = say("Nașii", "The godparents");
  for (const [ro, en, days, done, assignee] of [
    ["Alege meniul cu restaurantul", "Choose the menu with the restaurant", 11, false, "Ana, Mihai"],
    ["Plătește restul la formație", "Pay the band the rest", -3, false, "Mihai"],
    ["Trimite linkurile de invitație", "Send the invitation links", 5, false, "Ana"],
    ["Programează proba de machiaj", "Book the make-up trial", 33, false, "Ana"],
    ["Verifică actele pentru cununia civilă", "Check the papers for the civil ceremony", 61, false, "Mihai"],
    ["Alege melodia pentru dansul mirilor", "Pick the song for the first dance", 75, false, null],
    ["Rezervă restaurantul", "Book the restaurant", -75, true, "Ana, Mihai"],
    ["Comandă verighetele", "Order the rings", -40, true, godparents],
  ] as const)
    add("tasks", { title: say(ro, en), due_date: dayFromNow(days), assignee, done });
}

export function addDayPlan({ add, say }: WeddingWriter): void {
  const home = say("Acasă la mireasă", "The bride's home");
  const godparents = say("Nașii", "The godparents");
  for (const [time, ro, en, place, assignee, details] of [
    ["09:00", "Coafură și machiaj", "Hair and make-up", home, "Ana", null],
    ["11:00", "Vine fotograful", "The photographer arrives", home, "Mihai", null],
    ["14:00", "Plecăm spre biserică", "We leave for the church", null, godparents, null],
    ["21:00", "Dansul mirilor", "The first dance", null, "DJ", null],
    [
      "00:30",
      "Tortul",
      "The cake",
      null,
      null,
      say("Cu lumânări, după ce se sting luminile.", "With candles, once the lights are off."),
    ],
  ] as const)
    add("day_moments", { time, title: say(ro, en), place, assignee, details });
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
