"use client";

import { useState } from "react";

import { api } from "@/shared/client/api";
import { amountProblem, readAmount } from "@/shared/client/money";
import { findChangeEntry, undoChange } from "@/shared/client/undo";
import type { Currency } from "@/shared/domain/currency";
import type { Guest } from "@/shared/domain/records";
import { useAction } from "@/shared/hooks/useAction";
import { t } from "@/shared/i18n";

import { giftHolder, withEnvelope } from "../model/gift-entry";
import type { AmountTyped } from "../ui/AmountFields";

/** One envelope written down since the list was opened. */
export interface Envelope {
  key: string;
  name: string;
  amount: number;
  currency: Currency;
  /** Its entry in the history; null when it isn't known, and then there is no Undo. */
  changeId: number | null;
}

const EMPTY = { guestId: "", amount: "" };

/** The envelope being written down, and those before it. */
export function useEnvelopes(guests: Guest[], onSaved: () => void) {
  const { busy, error, run } = useAction();
  const [typed, setTyped] = useState<AmountTyped & { guestId: string }>({ ...EMPTY, currency: "RON" });
  const [saved, setSaved] = useState<Envelope[]>([]);
  const guest = guests.find(({ id }) => String(id) === typed.guestId);
  const holder = guest && giftHolder(guest, guests);

  async function save() {
    if (!guest || !holder) throw new Error(t("Pick a guest from the list."));
    const { currency } = typed;
    const amount = readAmount(typed.amount);
    if (!amount) throw new Error(amountProblem(typed.amount, true) ?? t("Fill in an amount more than 0."));
    const path = `/api/v1/guests/${holder.id}`;
    // Read again: the other half of the couple may be opening envelopes too.
    await api(path, { method: "PATCH", body: withEnvelope(await api<Guest>(path), amount, currency) });
    const changeId = await findChangeEntry("update", holder.id);
    setSaved((before) => [{ key: crypto.randomUUID(), name: guest.name, amount, currency, changeId }, ...before]);
    setTyped({ ...EMPTY, currency });
    onSaved();
  }

  return {
    typed,
    change: (some: Partial<typeof typed>) => setTyped((before) => ({ ...before, ...some })),
    holder,
    saved,
    busy,
    error,
    /** True once it is saved and the next can be typed. */
    save: () => run(save),
    undo: ({ key, changeId }: Envelope) =>
      run(async () => {
        if (changeId !== null) await undoChange(changeId);
        setSaved((before) => before.filter((one) => one.key !== key));
        onSaved();
      }, t("Could not undo this change.")),
  };
}
