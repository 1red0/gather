/** The rate something is converted at, as edited: today's, a chosen day's or, for what is left to pay, the item's own. */
export interface RateDraft {
  mode: "same" | "today" | "day";
  /** YYYY-MM-DD; only counts for a chosen day. */
  day: string;
}

/** `unset` is what no stored day means: today's rate for an item, the item's own for what is left to pay. */
export function rateDraft(stored: unknown, unset: "same" | "today"): RateDraft {
  if (typeof stored !== "string" || !stored) return { mode: unset, day: "" };
  return stored === "today" ? { mode: "today", day: "" } : { mode: "day", day: stored };
}

export function ratePayload({ mode, day }: RateDraft, unset: "same" | "today"): string | null {
  if (mode === unset) return null;
  return mode === "day" ? day : mode;
}
