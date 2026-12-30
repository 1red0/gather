import { readAmount, typedAmount } from "@/shared/client/money";
import type { Venue } from "@/shared/domain/records";

/** One fee as edited: the amount stays text until the form is saved. */
export interface FeeDraft {
  name: string;
  amount: string;
}

/** Most fees one venue can list (the server's limit too). */
export const MAX_FEES = 30;

export const feeDrafts = (fees: unknown): FeeDraft[] =>
  Array.isArray(fees) ? (fees as Venue["fees"]).map(({ name, amount }) => ({ name, amount: typedAmount(amount) })) : [];

/** Rows with a name or an amount; a row left fully empty is dropped. */
export const feePayload = (fees: FeeDraft[]) =>
  fees
    .filter((fee) => fee.name.trim() || fee.amount.trim())
    .map((fee) => ({ name: fee.name.trim(), amount: readAmount(fee.amount) ?? 0 }));
