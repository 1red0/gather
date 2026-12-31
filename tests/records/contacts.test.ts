/** Suppliers and guests can be called and written to (#383). */
import { beforeEach, describe, expect, it } from "vitest";

import { callLink, contactsOf, emailLink, messageLink, siteLink } from "@/features/records/model/contact-links";
import { signIn } from "../support/accounts";
import { at, call, ok } from "../support/api";

describe("the link of a contact", () => {
  it.each([
    ["0700 000 000", "tel:0700000000"],
    ["+40 (700) 000-000", "tel:+40700000000"],
    ["call after 6", null],
    ["", null],
    [null, null],
  ])("dials %s", (phone, link) => expect(callLink(phone)).toBe(link));

  it("writes to a number or an email", () => {
    expect(messageLink("0700 000 000")).toBe("sms:0700000000");
    expect(emailLink("a@example.com")).toBe("mailto:a@example.com");
    expect(emailLink("a@example.com?bcc=b@example.com")).toBeNull();
  });

  it("opens a site, also one saved without https://, and nothing else", () => {
    expect(siteLink("https://example.com/a")).toBe("https://example.com/a");
    expect(siteLink("www.example.com")).toBe("https://www.example.com");
    expect(siteLink("javascript:alert(1)")).toBeNull();
    expect(siteLink("ask Ana")).toBeNull();
  });

  it("leaves out the contacts that a record doesn't have", () => {
    expect(contactsOf({ contact_phone: "ask Ana", contact_email: null })).toEqual([
      { icon: "phone", text: "ask Ana", href: null },
    ]);
  });
});

describe("a supplier's name, phone and email", () => {
  beforeEach(signIn);
  const contact = { vendor_name: "Example Band", contact_phone: "0700 000 000", contact_email: "band@example.com" };

  it.each([
    ["entertainments", { type: "music" }],
    ["decorations", { decoration_type: "flowers" }],
    ["attires", { attire_type: "bride" }],
    ["otherExpenses", { category: "rings" }],
    ["photoVideos", { type: "photography" }],
  ] as const)("are kept for %s", async (list, body) => {
    expect(await ok(list, "POST", { body: { ...body, ...contact } })).toMatchObject(contact);
  });

  it("asks for a real number where there was no field before", async () => {
    const band = await ok("entertainments", "POST", { body: { type: "music" } });
    expect((await call("entertainment", "PATCH", { ...at(band.id), body: { contact_phone: "Ana" } })).status).toBe(422);
  });
});
