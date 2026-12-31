/** The money a guest gave. An envelope can hold lei and euros, so there is an amount for each. */
export const GIFT_FIELDS = ["gift_amount", "gift_amount_eur"] as const;

export type Gift = Record<(typeof GIFT_FIELDS)[number], number | null>;

export const NO_GIFT: Gift = { gift_amount: null, gift_amount_eur: null };

const sum = (one: number | null, other: number | null) => (other === null ? one : (one ?? 0) + other);

/** Two gifts as one, each currency on its own. */
export const bothGifts = (one: Gift, other: Gift): Gift => ({
  gift_amount: sum(one.gift_amount, other.gift_amount),
  gift_amount_eur: sum(one.gift_amount_eur, other.gift_amount_eur),
});

/** Whether anything was recorded. */
export const hasGift = (gift: Gift): boolean => GIFT_FIELDS.some((field) => (gift[field] ?? 0) > 0);

/** The whole gift in RON, at `ronPerEur` for its euros; null when there is none. */
export const giftInRon = ({ gift_amount: ron, gift_amount_eur: eur }: Gift, ronPerEur: number): number | null =>
  sum(ron, eur && eur * ronPerEur);
