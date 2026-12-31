/** Envelopes written down one after another, without each guest's whole form. */
import { findPartner, isCouple } from "@/features/guests/model/pairs";
import { formatAmount } from "@/shared/client/money";
import type { Currency } from "@/shared/domain/currency";
import { bothGifts, NO_GIFT, type Gift } from "@/shared/domain/gifts";
import type { Guest } from "@/shared/domain/records";

/** Everyone whose name can be on an envelope. */
export const giftGivers = (guests: Guest[]): Guest[] => guests.filter(({ guest_type: type }) => !isCouple(type));

/** Whose row holds the gift: a pair gives one, kept on the guest who brings the plus-one. */
export function giftHolder(guest: Guest, guests: Guest[]): Guest {
  const partner = findPartner(guest, guests);
  return partner && guest.partner_id === null ? partner : guest;
}

const inEnvelope = (amount: number, currency: Currency): Gift => ({
  ...NO_GIFT,
  [currency === "EUR" ? "gift_amount_eur" : "gift_amount"]: amount,
});

/** What to save on the guest: the envelope, with what they gave before. */
export function withEnvelope(before: Gift, amount: number, currency: Currency): Partial<Gift> {
  const { gift_amount, gift_amount_eur } = bothGifts(before, inEnvelope(amount, currency));
  return currency === "EUR" ? { gift_amount_eur } : { gift_amount };
}

/** "500,00 RON + 100,00 €"; empty when nothing was given. */
export const giftText = ({ gift_amount: ron, gift_amount_eur: eur }: Gift): string =>
  [ron ? formatAmount(ron, "RON") : "", eur ? formatAmount(eur, "EUR") : ""].filter(Boolean).join(" + ");

/** What these envelopes hold together. */
export const envelopesTotal = (envelopes: ReadonlyArray<{ amount: number; currency: Currency }>): Gift =>
  envelopes.reduce((total, { amount, currency }) => bothGifts(total, inEnvelope(amount, currency)), NO_GIFT);
