/** Sending invitations: the message with a guest's link, and who still has to get one. */
import { describe, expect, it } from "vitest";

import { hasChat, messageFor, patternOf, whatsAppUrl } from "@/features/guests/model/invitation-message";
import { invitedOf } from "@/features/guests/model/invitations";
import { aGuest } from "../support/records";

const URL = "https://app.example/rsvp/abc";
const ana = { names: ["Ana Test"], phone: "0712 345 678", url: URL };
const pair = { names: ["Dan", "Eva"], phone: null, url: `${URL}d` };

describe("the message with a guest's link", () => {
  it("greets without a name, holds the link and is signed by the couple", () => {
    const message = messageFor(ana, "ro", { couple: "Maria & Radu" });
    expect(message).toMatch(/^Bună! /);
    expect(message).not.toContain("Ana Test");
    expect(message).toContain(URL);
    expect(message.endsWith("\n\nMaria & Radu")).toBe(true);
  });

  it("in English opens the page in English too", () => {
    const message = messageFor(pair, "en", { couple: null });
    expect(message).toMatch(/^Hello! /);
    expect(message.endsWith(`${URL}d?lang=en`)).toBe(true);
  });

  it("keeps the couple's own words for the next guest, with that guest's name and link", () => {
    const pattern = patternOf(`Dragă Ana Test, vino! ${URL}`, ana, "ro") ?? "";
    expect(messageFor(pair, "ro", { couple: null, pattern })).toBe(`Dragă Dan și Eva, vino! ${URL}d`);
  });

  it("keeps words without a name as they are, also when a name is in the signature or in another word", () => {
    const dan = { ...ana, names: ["Dan"] };
    const words = `Salut! Dansăm împreună? ${URL}\n\nMaria & Dan`;
    const pattern = patternOf(words, dan, "ro") ?? "";
    expect(messageFor(pair, "ro", { couple: null, pattern })).toBe(words.replace(URL, `${URL}d`));
  });

  it("keeps words meant for one guest to that guest", () => {
    expect(patternOf(`Dragă Anuța, vino! ${URL}`, ana, "ro")).toBeNull();
    expect(patternOf("Dragă Ana Test, te sun eu", ana, "ro")).toBeNull();
  });
});

describe("the WhatsApp chat", () => {
  it.each([
    ["0712 345 678", "40712345678"],
    ["+44 (0)20 7946-0958", "4402079460958"],
    ["0040 712 345 678", "40712345678"],
    ["712 345 678", ""],
    [null, ""],
  ])("of %s is at %s", (phone, number) => {
    const to = { ...ana, phone };
    expect(whatsAppUrl(to, "Bună & bine")).toBe(`https://wa.me/${number}?text=Bun%C4%83%20%26%20bine`);
    expect(hasChat(to)).toBe(number !== "");
  });
});

it("everyone who gets a link is listed once, by how far their invitation is", () => {
  const guests = [
    aGuest({ id: 1, name: "Ana" }),
    aGuest({ id: 2, name: "Dan", partner_id: 3, rsvp_token: "abc", rsvp_sent: true }),
    aGuest({ id: 3, name: "Eva" }),
    aGuest({ id: 4, name: "Ion", rsvp_status: "no" }),
    aGuest({ id: 5, name: "Nașa", guest_type: "godparent" }),
    aGuest({ id: 6, name: "Mia", rsvp_token: "abd", rsvp_responded_at: "1" as never }),
    // Their link was opened to look at, and never sent.
    aGuest({ id: 7, name: "Teo", rsvp_token: "abe" }),
    aGuest({ id: 8, name: "Zoe", rsvp_group_id: 2 }),
  ];
  expect(invitedOf(guests).map(({ guest, partner, step }) => [guest.name, partner?.name, step])).toEqual([
    ["Ana", undefined, "to_send"],
    ["Dan", "Eva", "sent"],
    ["Ion", undefined, "answered"],
    ["Mia", undefined, "answered"],
    ["Teo", undefined, "to_send"],
    ["Zoe", undefined, "sent"],
  ]);
});
