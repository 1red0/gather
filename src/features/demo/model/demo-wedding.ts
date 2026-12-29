/**
 * The invented wedding visitors try the app with (demo.ts). Nobody and nothing
 * in it is real: no name, address or number may ever be copied from a wedding
 * in the database. Dates count from today, so the demo never grows old.
 */
import type { Lang } from "@/shared/i18n";

import type { Guest, SeatingTable } from "@/shared/domain/records";

import type { ApiRecord } from "@/shared/client/api";

export const DEMO_RATE = 5.2;
/** Ana & Mihai's day is a Saturday at least this many days away. */
const DAYS_AHEAD = 230;

/** The date this many days from now, as YYYY-MM-DD in local time. */
export function dayFromNow(days: number): string {
  const day = new Date();
  day.setDate(day.getDate() + days);
  return [day.getFullYear(), String(day.getMonth() + 1).padStart(2, "0"), String(day.getDate()).padStart(2, "0")].join(
    "-",
  );
}

export function demoWeddingDay(): string {
  return dayFromNow(DAYS_AHEAD + ((6 - new Date().getDay() - (DAYS_AHEAD % 7) + 14) % 7));
}

/** The rows of each table, named as in the database. */
export type DemoTable =
  | "guests"
  | "tables"
  | "venues"
  | "attires"
  | "decorations"
  | "entertainments"
  | "photo_videos"
  | "other_expenses"
  | "tasks"
  | "event_details"
  | "room_plan"
  | "room_features";
/** Rows the demo changes by the name of their fields, as the server does. */
export type DemoGuest = Guest & ApiRecord;
export type DemoSeatingTable = SeatingTable & ApiRecord;
export type DemoRows = Record<Exclude<DemoTable, "guests" | "tables">, ApiRecord[]> & {
  guests: DemoGuest[];
  tables: DemoSeatingTable[];
};

const PAID = {
  currency: "RON",
  rate_on: null,
  rate: null,
  rest_rate_on: null,
  rest_rate: null,
  due_date: null,
  notes: null,
  payments: [],
};

/** Every field of a new row, before the form's own: what the API answers with (tests/demo.test.ts compares them). */
export const BLANK: Record<DemoTable, Record<string, unknown>> = {
  guests: {
    name: "",
    guest_type: "friend",
    guest_side: "both",
    phone: null,
    partner_id: null,
    plus_one: false,
    rsvp_status: "pending",
    table_id: null,
    menu_type: "standard",
    gift_amount: null,
    rsvp_token: null,
    rsvp_responded_at: null,
    attends_church: false,
    attends_city_hall: false,
    church_answer: null,
    city_hall_answer: null,
    children_count: 0,
    children_menus: [],
    added_by_rsvp: false,
    notes: null,
    rsvp_message: null,
    rsvp_group_id: null,
  },
  tables: {
    table_number: 0,
    name: null,
    table_type: "guests",
    capacity: 10,
    notes: null,
    plan_x: null,
    plan_y: null,
    plan_rotation: null,
    plan_shape: null,
  },
  venues: {
    ...PAID,
    name: "",
    venue_type: "restaurant",
    address: null,
    contact_email: null,
    contact_phone: null,
    contact_website: null,
    map_url: null,
    capacity: null,
    price_menu_standard: null,
    price_menu_vegetarian: null,
    price_menu_child: null,
    price_menu_child_vegetarian: null,
    price_menu_vendor: null,
    price_drinks: null,
    drinks_price_mode: "fixed_per_person",
    price_drinks_total: null,
    fees: [],
  },
  attires: { ...PAID, attire_type: "common", attire_category: "other", description: null, price: null },
  decorations: { ...PAID, name: "", description: null, price: null, quantity: null, decoration_type: "other" },
  entertainments: {
    ...PAID,
    type: "other",
    description: null,
    price: null,
    team_menus_standard: null,
    team_menus_vegetarian: null,
  },
  photo_videos: {
    ...PAID,
    type: "other",
    description: null,
    contact_email: null,
    contact_phone: null,
    contact_website: null,
    price: null,
    team_menus_standard: null,
    team_menus_vegetarian: null,
  },
  other_expenses: { ...PAID, name: "", category: "other", description: null, link: null, price: null },
  tasks: { title: "", due_date: null, done: false, notes: null },
  event_details: {},
  room_plan: { width: 20, length: 14 },
  room_features: { kind: "other", label: null, x: 0, y: 0, width: 2, length: 2, rotation: 0 },
};

type Side = "bride" | "groom" | "both";
type Rsvp = "yes" | "no" | "pending";
interface Extra {
  /** The plus-one's name; "veg:" in front for a vegetarian menu. */
  with?: string;
  veg?: boolean;
  /** One menu per child. */
  children?: Array<"child" | "vegetarian">;
  church?: boolean;
  cityHall?: boolean;
  notes?: string;
  message?: string;
}

/** The invented wedding, with what the couple wrote in this language. */
export function demoWedding(lang: Lang): DemoRows {
  const say = (ro: string, en: string) => (lang === "ro" ? ro : en);
  const rows = Object.fromEntries(Object.keys(BLANK).map((table) => [table, []])) as unknown as DemoRows;
  const add = <Name extends DemoTable>(table: Name, values: Record<string, unknown>): DemoRows[Name][number] => {
    const row = { id: rows[table].length + 1, ...structuredClone(BLANK[table]), ...values } as DemoRows[Name][number];
    (rows[table] as ApiRecord[]).push(row);
    return row;
  };
  let payments = 0;
  const paid = (...list: Array<[daysAgo: number, amount: number, currency?: "RON" | "EUR"]>) =>
    list.map(([daysAgo, amount, currency = "RON"]) => ({
      id: ++payments,
      paid_on: dayFromNow(-daysAgo),
      amount,
      currency,
      rate: DEMO_RATE,
      note: null,
    }));

  // Tables: 1 is the couple's, 2 the parents'.
  add("tables", {
    table_number: 1,
    table_type: "wedding_party",
    capacity: 6,
    name: say("Mirii și nașii", "The couple"),
  });
  add("tables", { table_number: 2, table_type: "parents", capacity: 4, name: say("Părinții", "The parents") });
  for (const [number, ro, en] of [
    [3, "Familia miresei", "Bride's family"],
    [4, "Familia mirelui", "Groom's family"],
    [5, "Colegii de facultate", "University friends"],
    [6, "Colegii de la birou", "Work friends"],
    [7, "Prietenii din copilărie", "Childhood friends"],
    [8, "Vecinii", "Neighbours"],
  ] as const) {
    add("tables", { table_number: number, name: say(ro, en), ...(number === 8 && { capacity: 8 }) });
  }

  const guest = (
    name: string,
    type: string,
    side: Side | "none",
    rsvp: Rsvp,
    table: number | null,
    extra: Extra = {},
  ) => {
    const special = type === "bride" || type === "groom" || type === "godparent";
    const shared = {
      guest_type: type,
      guest_side: side,
      rsvp_status: rsvp,
      table_id: table,
      attends_church: special || !!extra.church,
      attends_city_hall: special || !!extra.cityHall,
      church_answer: !special && extra.church && rsvp !== "pending" ? rsvp : null,
      city_hall_answer: !special && extra.cityHall && rsvp !== "pending" ? rsvp : null,
    };
    const answered =
      extra.message || (!special && rsvp !== "pending") ? Date.now() - (rows.guests.length + 2) * 7_400_000 : null;
    const row = add("guests", {
      ...shared,
      name,
      menu_type: extra.veg ? "vegetarian" : "standard",
      plus_one: !!extra.with,
      children_count: extra.children?.length ?? 0,
      children_menus: extra.children ?? [],
      notes: extra.notes ?? null,
      rsvp_message: extra.message ?? null,
      rsvp_responded_at: answered,
      rsvp_token: answered ? `demo-${rows.guests.length + 1}` : null,
    });
    if (extra.with) {
      const vegetarian = extra.with.startsWith("veg:");
      row.partner_id = add("guests", {
        ...shared,
        name: extra.with.replace("veg:", ""),
        menu_type: vegetarian ? "vegetarian" : "standard",
      }).id;
    }
    return row;
  };
  const bride = guest("Ana Ionescu", "bride", "none", "yes", 1);
  const groom = guest("Mihai Stoica", "groom", "none", "yes", 1);
  Object.assign(bride, { partner_id: groom.id, plus_one: true });
  Object.assign(groom, { partner_id: bride.id, plus_one: true });
  guest("Irina Marin", "godparent", "bride", "yes", 1, { with: "Radu Marin" });
  guest("Elena Ionescu", "family", "bride", "yes", 2, { with: "Dan Ionescu", church: true, cityHall: true });
  guest("Maria Stoica", "family", "groom", "yes", 2, { with: "Ion Stoica", church: true, cityHall: true });
  guest("Ioana Ionescu", "family", "bride", "yes", 3, {
    with: "Vlad Neagu",
    church: true,
    cityHall: true,
    children: ["child", "vegetarian"],
    message: say(
      "Abia așteptăm! Cea mică exersează deja dansul.",
      "We can't wait! The little one is already practising her dance.",
    ),
  });
  guest("Paul Ionescu", "family", "bride", "yes", 3, { with: "Diana Ionescu", church: true });
  guest("Lucia Dobre", "family", "bride", "yes", 3, {
    church: true,
    veg: true,
    notes: say("Un loc departe de boxe.", "A seat away from the speakers."),
  });
  guest("Sorin Dobre", "family", "bride", "pending", 3, { church: true });
  guest("Cristian Stoica", "family", "groom", "yes", 4, {
    with: "Alina Stoica",
    church: true,
    cityHall: true,
    children: ["child"],
  });
  guest("Viorica Stoica", "family", "groom", "yes", 4, {
    church: true,
    message: say("Vin cu drag, dragii mei.", "I'll be there with all my love."),
  });
  guest("Gabriel Lungu", "family", "groom", "yes", 4, { with: "veg:Oana Lungu", church: true });
  guest("Teodor Lungu", "family", "groom", "no", null, {
    church: true,
    message: say("Sunt plecat din țară atunci, dar vă îmbrățișez.", "I'm abroad that week, but I send you a big hug."),
  });
  guest("Andra Pavel", "friend", "bride", "yes", 5, { with: "Tudor Pavel" });
  guest("Bianca Tomescu", "friend", "bride", "yes", 5, { veg: true });
  guest("Matei Rusu", "friend", "both", "yes", 5, { with: "Carmen Rusu", children: ["child"] });
  guest("Ilinca Barbu", "friend", "bride", "yes", 5);
  guest("Răzvan Enache", "friend", "groom", "yes", 6, { with: "Simona Enache" });
  guest("Laura Vasile", "friend", "bride", "yes", 6);
  guest("Horia Manea", "friend", "groom", "yes", 6, { with: "veg:Miruna Manea" });
  guest("Dragoș Petcu", "friend", "groom", "pending", 6);
  guest("Alexandru Sava", "friend", "groom", "yes", 7, { with: "Raluca Sava", cityHall: true });
  guest("Cosmin Albu", "friend", "groom", "yes", 7);
  guest("Daria Nistor", "friend", "bride", "yes", 7, { with: "Luca Nistor", children: ["vegetarian"] });
  guest("Mirela Oprea", "friend", "both", "yes", 8, { with: "Nicu Oprea" });
  // Still without a table: something to do on the seating page.
  guest("Adela Cristea", "friend", "bride", "yes", null, { with: "Ștefan Cristea" });
  guest("Bogdan Filip", "friend", "groom", "yes", null);
  guest("Sabina Iancu", "friend", "bride", "yes", null, { veg: true });
  guest("Victor Moraru", "friend", "both", "pending", null, { with: "Ema Moraru" });
  guest("Lidia Anghel", "family", "bride", "pending", null, { church: true });
  guest("Rareș Dinu", "friend", "groom", "pending", null);
  guest("Corina Zaharia", "friend", "bride", "no", null);

  const contact = (name: string) => ({
    contact_email: `${name}@example.com`,
    contact_website: `https://${name}.example.com`,
  });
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
    due_date: dayFromNow(24),
    payments: paid([75, 1500, "EUR"]),
    notes: say("Terasa acoperită e inclusă în preț.", "The covered terrace is included in the price."),
  });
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
  // A second restaurant to compare with the one picked.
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

  add("attires", {
    attire_type: "bride",
    attire_category: "dress",
    description: say("Dantelă, cu mâneci lungi", "Lace, with long sleeves"),
    price: 5200,
    payments: paid([60, 2000]),
    due_date: dayFromNow(38),
  });
  add("attires", {
    attire_type: "bride",
    attire_category: "shoes",
    description: say("Ivoire, toc mic", "Ivory, low heel"),
    price: 480,
    payments: paid([20, 480]),
  });
  add("attires", {
    attire_type: "groom",
    attire_category: "suit",
    description: say("Bleumarin, pe comandă", "Navy, made to measure"),
    price: 2600,
    payments: paid([31, 1000]),
    due_date: dayFromNow(52),
  });
  add("attires", {
    attire_type: "groom",
    attire_category: "accessories",
    description: say("Papion și butoni", "Bow tie and cufflinks"),
    price: 240,
  });

  add("decorations", {
    decoration_type: "flowers",
    name: say("Aranjamente pentru mese", "Table arrangements"),
    quantity: 8,
    price: 220,
    due_date: dayFromNow(90),
  });
  add("decorations", {
    decoration_type: "candles",
    name: say("Sfeșnice din sticlă", "Glass candle holders"),
    quantity: 24,
    price: 18,
    payments: paid([9, 432]),
  });
  add("decorations", {
    decoration_type: "backdrop",
    name: say("Arcadă cu bujori", "Peony arch"),
    quantity: 1,
    price: 1400,
  });
  add("decorations", {
    decoration_type: "lighting",
    name: say("Ghirlande luminoase", "String lights"),
    quantity: 6,
    price: 75,
  });

  add("entertainments", {
    type: "music",
    description: say("Formația, 5 ore", "The band, 5 hours"),
    price: 1800,
    currency: "EUR",
    team_menus_standard: 4,
    team_menus_vegetarian: 1,
    payments: paid([48, 500, "EUR"]),
    due_date: dayFromNow(-3),
  });
  add("entertainments", {
    type: "music",
    description: say("DJ după miezul nopții", "DJ after midnight"),
    price: 1500,
    team_menus_standard: 1,
  });
  add("entertainments", {
    type: "objects",
    description: say("Cabină foto cu recuzită", "Photo booth with props"),
    price: 1100,
  });

  add("photo_videos", {
    type: "photo_video",
    description: say("Doi fotografi și un videograf", "Two photographers and a videographer"),
    ...contact("studio"),
    price: 9500,
    team_menus_standard: 2,
    team_menus_vegetarian: 1,
    payments: paid([82, 2500]),
    due_date: dayFromNow(17),
  });

  add("other_expenses", {
    category: "rings",
    name: say("Aur alb, gravate", "White gold, engraved"),
    price: 4300,
    payments: paid([40, 4300]),
  });
  add("other_expenses", { category: "favors", name: say("Borcănele cu miere", "Little jars of honey"), price: 850 });
  add("other_expenses", {
    category: "beauty",
    name: say("Machiaj și coafură", "Make-up and hair"),
    price: 900,
    due_date: dayFromNow(120),
  });
  add("other_expenses", {
    category: "transport",
    name: say("Autocar pentru invitați", "Coach for the guests"),
    price: 1300,
  });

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
    budget_amount: 90_000,
    budget_currency: "RON",
  });

  add("room_plan", { width: 22, length: 16 });
  add("room_features", { kind: "dance_floor", x: 11, y: 8, width: 6, length: 5 });
  add("room_features", { kind: "stage", x: 11, y: 14.3, width: 5, length: 2.6 });
  add("room_features", { kind: "bar", x: 19.6, y: 0.9, width: 4, length: 1 });
  add("room_features", { kind: "cake", x: 1.6, y: 14.4, width: 1.2, length: 1.2 });
  add("room_features", { kind: "entrance", x: 19, y: 15.8, width: 2, length: 0.4 });
  for (const [id, x, y] of [
    [1, 11, 1.9],
    [2, 5.2, 2.4],
    [3, 2.9, 6.3],
    [4, 19, 6.3],
    [5, 2.9, 10.6],
    [6, 19, 10.6],
    [7, 6.4, 13],
    [8, 15.8, 13],
  ] as const) {
    Object.assign(rows.tables[id - 1], { plan_x: x, plan_y: y, plan_rotation: 0 });
  }
  return rows;
}
