/** What the demo's couple buys and orders. */
import { dayFromNow } from "../dates";
import { contact, type WeddingWriter } from "./writer";

function addAttire({ add, say, paid }: WeddingWriter): void {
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
}

function addDecor({ add, say, paid }: WeddingWriter): void {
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
}

function addVendors({ add, say, paid }: WeddingWriter): void {
  add("entertainments", {
    type: "music",
    description: say("Formația, 5 ore", "The band, 5 hours"),
    vendor_name: say("Formația Exemplu", "The Example Band"),
    contact_email: "formatia@example.com",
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
  add("entertainments", {
    type: "music",
    description: say("Cvartet de coarde la cocktail", "String quartet for the cocktail hour"),
    price: 2400,
    booking_status: "offer",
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
}

function addOtherExpenses({ add, say, paid }: WeddingWriter): void {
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
}

/** Payments are numbered in the order they are added here. */
export function addExpenses(writer: WeddingWriter): void {
  addAttire(writer);
  addDecor(writer);
  addVendors(writer);
  addOtherExpenses(writer);
}
