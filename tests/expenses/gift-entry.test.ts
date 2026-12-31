import { describe, expect, it } from "vitest";

import { envelopesTotal, giftGivers, giftHolder, giftText, withEnvelope } from "@/features/expenses/model/gift-entry";
import { dataInRon, readyToPrice } from "@/features/expenses/model/item-money";
import { giftInRon, hasGift, NO_GIFT } from "@/shared/domain/gifts";

import { aGuest, aPlanner } from "../support/records";

describe("envelopes written down one after another", () => {
  const holder = aGuest({ id: 1, name: "Dan", plus_one: true, partner_id: 2, gift_amount: 300 });
  const plusOne = aGuest({ id: 2, name: "Ioana" });
  const alone = aGuest({ id: 3, name: "Sorin" });
  const guests = [holder, plusOne, alone, aGuest({ id: 4, guest_type: "bride" })];

  it("takes either name of a pair, and keeps the gift on who brings the other", () => {
    expect(giftGivers(guests).map(({ id }) => id)).toEqual([1, 2, 3]);
    expect(guests.slice(0, 3).map((guest) => giftHolder(guest, guests).id)).toEqual([1, 1, 3]);
  });

  it("adds the envelope to what they gave before, in its own currency", () => {
    expect(withEnvelope(holder, 200, "RON")).toEqual({ gift_amount: 500 });
    expect(withEnvelope(holder, 200, "EUR")).toEqual({ gift_amount_eur: 200 });
  });

  it("says a gift in both currencies, and adds up the envelopes", () => {
    const total = envelopesTotal([
      { amount: 500, currency: "RON" },
      { amount: 100, currency: "EUR" },
      { amount: 250, currency: "RON" },
    ]);
    expect(total).toEqual({ gift_amount: 750, gift_amount_eur: 100 });
    expect(giftText(total)).toMatch(/750.* \+ .*100/);
    expect(giftText(NO_GIFT)).toBe("");
  });
});

describe("gifts in euros among the wedding's money", () => {
  it("count at today's rate, and wait for it", () => {
    const guest = aGuest({ id: 1, gift_amount: 100, gift_amount_eur: 200 });
    const data = aPlanner({ guests: [guest] });
    expect(giftInRon(guest, 5)).toBe(1100);
    expect(giftInRon(NO_GIFT, 5)).toBeNull();
    expect(hasGift(aGuest({ id: 2, gift_amount_eur: 50 }))).toBe(true);
    expect(dataInRon(data, 5, "RON").guests[0]).toMatchObject({ gift_amount: 1100, gift_amount_eur: null });
    expect(readyToPrice(data, null)).toBe(false);
    expect(readyToPrice(aPlanner({}), null)).toBe(true);
  });
});
