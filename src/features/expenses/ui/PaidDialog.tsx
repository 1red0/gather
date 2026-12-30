"use client";

import { useState } from "react";

import { resource } from "@/features/records/model/resources";
import { api } from "@/shared/client/api";
import { refusalText } from "@/shared/client/error-text";
import { formatDate, todayIso } from "@/shared/client/format";
import { amountProblem, formatAmount, knownAmount, readAmount, typedAmount } from "@/shared/client/money";
import { findChangeEntry } from "@/shared/client/undo";
import { FALLBACK_RATE } from "@/shared/domain/currency";
import type { PaidRecord } from "@/shared/domain/records";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { useSaving } from "@/shared/hooks/useSaving";
import { useUndoChange } from "@/shared/hooks/useUndo";
import { t } from "@/shared/i18n";
import { DialogActions } from "@/shared/ui/DialogActions";
import { DialogField } from "@/shared/ui/DialogField";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { Loading } from "@/shared/ui/Loading";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { SmallDialog } from "@/shared/ui/SmallDialog";

import { convert, currencyOf } from "../model/item-money";
import { asksNext, covers, paidChanges, type ToPay } from "../model/record-paid";
import { AmountFields, type AmountTyped } from "./AmountFields";

interface Typed extends AmountTyped {
  paid_on: string;
  next: string;
}

/** Another currency turns the amount into it, at today's rate. */
function inCurrency(typed: Typed, { amount, currency }: AmountTyped, rate: number): AmountTyped {
  const known = readAmount(amount);
  if (currency === typed.currency || !known) return { amount, currency };
  return { currency, amount: typedAmount(convert(known, typed.currency, currency, rate)) };
}

/** What stops it from being saved, in words; null when nothing does. */
function problemWith({ amount, paid_on }: Typed): string | null {
  if (!readAmount(amount)) return amountProblem(amount, true) ?? t("Fill in an amount more than 0.");
  if (!paid_on) return t("Say which day it was paid.");
  return paid_on > todayIso() ? refusalText({ code: "paymentInFuture" }) : null;
}

function PaidForm({
  record,
  toPay: { line, due },
  onSaved,
  onCancel,
}: {
  record: PaidRecord;
  toPay: ToPay;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const { exchangeRate } = usePlanner();
  const rate = exchangeRate?.rate ?? FALLBACK_RATE.rate;
  const [typed, setTyped] = useState<Typed>({
    amount: typedAmount(due.own?.amount),
    currency: currencyOf(record),
    paid_on: todayIso(),
    next: "",
  });
  const sayUndo = useUndoChange(onSaved);
  const change = (changes: Partial<Typed>) => setTyped({ ...typed, ...changes });
  const paid = { ...typed, amount: knownAmount(typed.amount) ?? 0 };
  const asked = asksNext(record, due, paid, covers(due, paid, rate));
  const { error, saving, submit } = useSaving(async () => {
    const problem = problemWith(typed);
    if (problem) throw new Error(problem);
    const path = `${resource(line.resource).endpoint}/${line.id}`;
    await api(path, { method: "PATCH", body: paidChanges(record, due, asked ? paid : { ...paid, next: null }, rate) });
    onSaved();
    sayUndo(
      t("Payment saved: {amount}.", { amount: formatAmount(paid.amount, paid.currency) }),
      await findChangeEntry("update", line.id),
    );
  });
  return (
    <form className="member-form" noValidate onSubmit={submit}>
      <AmountFields typed={typed} onChange={(next) => change(inCurrency(typed, next, rate))} />
      <DialogField
        type="date"
        label={t("Paid on")}
        max={todayIso()}
        value={typed.paid_on}
        onChange={(paid_on) => change({ paid_on })}
      />
      {asked && (
        <DialogField
          type="date"
          label={t("When is the next payment?")}
          hint={t("The date it was due, {date}, has come. Leave this empty if you don't know the next one yet.", {
            date: formatDate(record.due_date),
          })}
          value={typed.next}
          onChange={(next) => change({ next })}
        />
      )}
      <ErrorMessage error={error} />
      <DialogActions action={t("Save payment")} saving={saving} onCancel={onCancel} />
    </form>
  );
}

/** "I paid": writes a payment down without opening the item's whole form. The item is read again first, so nothing newer is lost. */
export function PaidDialog({ toPay, onSaved, onClose }: { toPay: ToPay; onSaved: () => void; onClose: () => void }) {
  const { line } = toPay;
  const { data, error, reload } = useLoaded<PaidRecord>(`${resource(line.resource).endpoint}/${line.id}`);
  return (
    <SmallDialog title={t("Paid: {name}", { name: line.item })} onClose={onClose}>
      {(close) =>
        data ? (
          <PaidForm
            record={data}
            toPay={toPay}
            onSaved={() => {
              onSaved();
              close();
            }}
            onCancel={close}
          />
        ) : (
          <Loading variant="cards" rows={1} error={error} onRetry={reload} />
        )
      }
    </SmallDialog>
  );
}
