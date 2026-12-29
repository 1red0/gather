"use client";

import type { FileEditing } from "@/features/attachments/hooks/useFileEditing";
import { AttachmentList } from "@/features/attachments/ui/AttachmentList";
import { CURRENCIES, type Currency } from "@/shared/domain/currency";
import { t } from "@/shared/i18n";
import { lockProps, useViewOnly } from "@/shared/ui/ViewOnly";

import { formatIn } from "../model/item-money";
import type { PaymentDraft } from "../model/payment-drafts";

interface PaymentRowProps {
  payment: PaymentDraft;
  /** Its place in the list, from 1. */
  n: number;
  today: string;
  /** The item's currency, the rate the payment counts at and what it is worth then; null when not known yet. */
  counted: { currency: Currency; rate: number | null; worth: number | null };
  files: FileEditing;
  onChange: (change: Partial<PaymentDraft>) => void;
  onRemove: () => void;
}

/** One payment: when, how much, in which currency, a note and its receipts. */
export function PaymentRow({
  payment,
  n,
  today,
  counted: { currency, rate, worth },
  files,
  onChange,
  onRemove,
}: PaymentRowProps) {
  const viewOnly = useViewOnly();
  return (
    <li className={`payment-row${viewOnly ? " is-locked" : ""}`}>
      <input
        type="date"
        className="payment-date"
        aria-label={t("Payment {n}: date", { n })}
        required
        max={today}
        {...lockProps(viewOnly, viewOnly)}
        value={payment.paid_on}
        onChange={(event) => onChange({ paid_on: event.target.value })}
      />
      <input
        type="number"
        className="payment-amount"
        aria-label={t("Payment {n}: amount", { n })}
        placeholder={t("Amount")}
        required
        min={0.01}
        step="0.01"
        inputMode="decimal"
        {...lockProps(viewOnly)}
        value={payment.amount}
        onChange={(event) => onChange({ amount: event.target.value })}
      />
      <select
        className="payment-currency"
        aria-label={t("Payment {n}: currency", { n })}
        disabled={viewOnly}
        value={payment.currency}
        onChange={(event) => onChange({ currency: event.target.value as Currency })}
      >
        {CURRENCIES.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
      <input
        type="text"
        className="payment-note"
        aria-label={t("Payment {n}: note", { n })}
        placeholder={t("Note, e.g. deposit")}
        maxLength={200}
        {...lockProps(viewOnly)}
        value={payment.note}
        onChange={(event) => onChange({ note: event.target.value })}
      />
      {!viewOnly && (
        <button
          type="button"
          className="icon-button payment-remove"
          aria-label={t("Remove payment {n}", { n })}
          onClick={onRemove}
        >
          ×
        </button>
      )}
      {payment.currency !== currency && (
        <small className="payment-worth">
          {worth === null || rate === null
            ? t("Counted at the BNR rate of that day once you save.")
            : t("Counts as {amount} · 1 EUR = {rate} RON", {
                amount: formatIn(worth, currency),
                rate: rate.toFixed(4),
              })}
        </small>
      )}
      <AttachmentList editing={files} payment={payment} label={t("Payment {n}: receipt", { n })} />
    </li>
  );
}
