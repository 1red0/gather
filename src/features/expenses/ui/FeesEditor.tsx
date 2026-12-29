"use client";

import { formatIn } from "../model/item-money";
import type { Currency } from "@/shared/domain/currency";
import { t } from "@/shared/i18n";

import { lockProps, useViewOnly } from "@/shared/ui/ViewOnly";

/** One fee as edited: the amount stays text until the form is saved. */
export interface FeeDraft {
  name: string;
  amount: string;
}

/** Most fees one venue can list (the server's limit too). */
export const MAX_FEES = 30;

export const feeDrafts = (fees: unknown): FeeDraft[] =>
  Array.isArray(fees)
    ? fees.map((fee) => ({ name: String(fee?.name ?? ""), amount: fee?.amount == null ? "" : String(fee.amount) }))
    : [];

/** Rows with a name or an amount; a row left fully empty is dropped. */
export const feePayload = (fees: FeeDraft[]) =>
  fees
    .filter((fee) => fee.name.trim() || fee.amount.trim())
    .map((fee) => ({ name: fee.name.trim(), amount: Number(fee.amount || 0) }));

/** The fees of a church or City Hall, added one by one: what it is and how much. */
export function FeesEditor({
  fees,
  onChange,
  currency,
  label,
  hint,
}: {
  fees: FeeDraft[];
  onChange: (fees: FeeDraft[]) => void;
  currency: Currency;
  label: string;
  hint?: string;
}) {
  const update = (index: number, change: Partial<FeeDraft>) =>
    onChange(fees.map((fee, at) => (at === index ? { ...fee, ...change } : fee)));
  const viewOnly = useViewOnly();
  const total = feePayload(fees).reduce((sum, fee) => sum + (Number.isFinite(fee.amount) ? fee.amount : 0), 0);

  return (
    <div className="form-field is-wide fees-editor" role="group" aria-labelledby="fees-label">
      <span id="fees-label">{label}</span>
      {fees.length > 0 && (
        <ol className="fee-rows">
          {fees.map((fee, index) => (
            <li key={index} className={`fee-row${viewOnly ? " is-locked" : ""}`}>
              <input
                type="text"
                aria-label={t("Fee {n}: what it is", { n: index + 1 })}
                placeholder={t("e.g. Religious service")}
                required
                maxLength={120}
                {...lockProps(viewOnly)}
                value={fee.name}
                onChange={(event) => update(index, { name: event.target.value })}
              />
              <input
                type="number"
                aria-label={t("Fee {n}: amount ({currency})", { n: index + 1, currency })}
                placeholder={currency}
                required
                min={0}
                step="0.01"
                inputMode="decimal"
                {...lockProps(viewOnly)}
                value={fee.amount}
                onChange={(event) => update(index, { amount: event.target.value })}
              />
              {!viewOnly && (
                <button
                  type="button"
                  className="icon-button fee-remove"
                  aria-label={t("Remove fee {n}", { n: index + 1 })}
                  onClick={() => onChange(fees.filter((_, at) => at !== index))}
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
      <div className="fee-actions">
        {!viewOnly && (
          <button
            type="button"
            className="button button-secondary"
            disabled={fees.length >= MAX_FEES}
            onClick={() => onChange([...fees, { name: "", amount: "" }])}
          >
            + {t("Add fee")}
          </button>
        )}
        {fees.length > 0 && <small>{t("Total fees: {amount}", { amount: formatIn(total, currency) })}</small>}
      </div>
      {hint && <small className="field-hint">{hint}</small>}
    </div>
  );
}
