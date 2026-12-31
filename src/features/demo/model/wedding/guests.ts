/** The demo's guests, table by table. */
import { addDemoGuest as guest } from "./guest";
import type { WeddingWriter } from "./writer";

/** The couple and their godparents, at table 1. */
function addCouple(writer: WeddingWriter): void {
  const bride = guest(writer, { name: "Ana Ionescu", type: "bride", side: "none", table: 1 });
  const groom = guest(writer, { name: "Mihai Stoica", type: "groom", side: "none", table: 1 });
  Object.assign(bride, { partner_id: groom.id, plus_one: true });
  Object.assign(groom, { partner_id: bride.id, plus_one: true });
  guest(writer, { name: "Irina Marin", type: "godparent", side: "bride", table: 1, with: "Radu Marin" });
}

/** The parents at table 2, the bride's family at 3. */
function addBrideFamily(writer: WeddingWriter): void {
  const { say } = writer;
  guest(writer, {
    name: "Elena Ionescu",
    type: "family",
    side: "bride",
    table: 2,
    with: "Dan Ionescu",
    church: true,
    cityHall: true,
  });
  guest(writer, {
    name: "Maria Stoica",
    type: "family",
    side: "groom",
    table: 2,
    with: "Ion Stoica",
    church: true,
    cityHall: true,
  });
  guest(writer, {
    name: "Ioana Ionescu",
    type: "family",
    side: "bride",
    table: 3,
    with: "Vlad Neagu",
    church: true,
    cityHall: true,
    children: ["child", "vegetarian"],
    message: say(
      "Abia așteptăm! Cea mică exersează deja dansul.",
      "We can't wait! The little one is already practising her dance.",
    ),
  });
  guest(writer, { name: "Paul Ionescu", type: "family", side: "bride", table: 3, with: "Diana Ionescu", church: true });
  guest(writer, {
    name: "Lucia Dobre",
    type: "family",
    side: "bride",
    table: 3,
    church: true,
    veg: true,
    diet: say("Fără gluten", "Gluten-free"),
    notes: say("Un loc departe de boxe.", "A seat away from the speakers."),
  });
  guest(writer, { name: "Sorin Dobre", type: "family", side: "bride", rsvp: "pending", table: 3, church: true });
}

function addGroomFamily(writer: WeddingWriter): void {
  const { say } = writer;
  guest(writer, {
    name: "Cristian Stoica",
    type: "family",
    side: "groom",
    table: 4,
    with: "Alina Stoica",
    church: true,
    cityHall: true,
    children: ["child"],
  });
  guest(writer, {
    name: "Viorica Stoica",
    type: "family",
    side: "groom",
    table: 4,
    church: true,
    message: say("Vin cu drag, dragii mei.", "I'll be there with all my love."),
  });
  guest(writer, {
    name: "Gabriel Lungu",
    type: "family",
    side: "groom",
    table: 4,
    partnerVeg: true,
    with: "Oana Lungu",
    church: true,
  });
  guest(writer, {
    name: "Teodor Lungu",
    type: "family",
    side: "groom",
    rsvp: "no",
    table: null,
    church: true,
    message: say("Sunt plecat din țară atunci, dar vă îmbrățișez.", "I'm abroad that week, but I send you a big hug."),
  });
}

function addFriends(writer: WeddingWriter): void {
  guest(writer, { name: "Andra Pavel", type: "friend", side: "bride", table: 5, with: "Tudor Pavel" });
  guest(writer, { name: "Bianca Tomescu", type: "friend", side: "bride", table: 5, veg: true });
  guest(writer, {
    name: "Matei Rusu",
    type: "friend",
    side: "both",
    table: 5,
    with: "Carmen Rusu",
    children: ["child"],
  });
  guest(writer, {
    name: "Ilinca Barbu",
    type: "friend",
    side: "bride",
    table: 5,
    diet: writer.say("Alergie la nuci", "Allergic to nuts"),
  });
  guest(writer, { name: "Răzvan Enache", type: "friend", side: "groom", table: 6, with: "Simona Enache" });
  guest(writer, { name: "Laura Vasile", type: "friend", side: "bride", table: 6 });
  guest(writer, {
    name: "Horia Manea",
    type: "friend",
    side: "groom",
    table: 6,
    partnerVeg: true,
    with: "Miruna Manea",
  });
  guest(writer, { name: "Dragoș Petcu", type: "friend", side: "groom", rsvp: "pending", table: 6 });
  guest(writer, {
    name: "Alexandru Sava",
    type: "friend",
    side: "groom",
    table: 7,
    with: "Raluca Sava",
    cityHall: true,
  });
  guest(writer, { name: "Cosmin Albu", type: "friend", side: "groom", table: 7 });
  guest(writer, {
    name: "Daria Nistor",
    type: "friend",
    side: "bride",
    table: 7,
    with: "Luca Nistor",
    children: ["vegetarian"],
  });
  guest(writer, { name: "Mirela Oprea", type: "friend", side: "both", table: 8, with: "Nicu Oprea" });
}

/** Still without a table: something to do on the seating page. */
function addUnseated(writer: WeddingWriter): void {
  guest(writer, { name: "Adela Cristea", type: "friend", side: "bride", table: null, with: "Ștefan Cristea" });
  guest(writer, { name: "Bogdan Filip", type: "friend", side: "groom", table: null });
  guest(writer, { name: "Sabina Iancu", type: "friend", side: "bride", table: null, veg: true });
  guest(writer, {
    name: "Victor Moraru",
    type: "friend",
    side: "both",
    rsvp: "pending",
    table: null,
    with: "Ema Moraru",
  });
  guest(writer, { name: "Lidia Anghel", type: "family", side: "bride", rsvp: "pending", table: null, church: true });
  guest(writer, { name: "Rareș Dinu", type: "friend", side: "groom", rsvp: "pending", table: null });
  guest(writer, { name: "Corina Zaharia", type: "friend", side: "bride", rsvp: "no", table: null });
}

export function addGuests(writer: WeddingWriter): void {
  addCouple(writer);
  addBrideFamily(writer);
  addGroomFamily(writer);
  addFriends(writer);
  addUnseated(writer);
}
