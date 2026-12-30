import { readAmount, typedAmount } from "@/shared/client/money";
import type { PaidRecord } from "@/shared/domain/records";

/** One planned instalment as edited: the amount stays text until the form is saved. */
export interface PlannedDraft {
  /** Unique in the form, so removing a row never moves another row's typing. */
  key: string;
  due_on: string;
  amount: string;
  note: string;
}

export const newPlanned = (): PlannedDraft => ({ key: crypto.randomUUID(), due_on: "", amount: "", note: "" });

export const plannedDrafts = (planned: unknown): PlannedDraft[] =>
  Array.isArray(planned)
    ? (planned as PaidRecord["planned_payments"]).map(({ due_on, amount, note }, index) => ({
        key: `saved-${index}`,
        due_on,
        amount: typedAmount(amount),
        note: note ?? "",
      }))
    : [];

/** Soonest first, as they are stored. */
export const plannedPayload = (planned: PlannedDraft[]) =>
  planned
    .map(({ due_on, amount, note }) => ({ due_on, amount: readAmount(amount), note: note.trim() || null }))
    .sort((left, right) => left.due_on.localeCompare(right.due_on));
