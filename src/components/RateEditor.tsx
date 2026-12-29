"use client";

import { useEffect, useState } from "react";

import { api } from "@/lib/client/api";
import { todayIso } from "@/lib/client/format";
import type { ExchangeRate } from "@/lib/domain/currency";
import { t } from "@/lib/i18n";

import { rateNote, usePlanner } from "./PlannerContext";
import { lockProps, useViewOnly } from "./ViewOnly";

/** The rate something is converted at, as edited: today's, a chosen day's or, for what is left to pay, the item's own. */
export interface RateDraft {
  mode: "same" | "today" | "day";
  /** YYYY-MM-DD; only counts for a chosen day. */
  day: string;
}

/** `unset` is what no stored day means: today's rate for an item, the item's own for what is left to pay. */
export const rateDraft = (stored: unknown, unset: "same" | "today"): RateDraft =>
  typeof stored !== "string" || !stored
    ? { mode: unset, day: "" }
    : stored === "today"
      ? { mode: "today", day: "" }
      : { mode: "day", day: stored };

export const ratePayload = ({ mode, day }: RateDraft, unset: "same" | "today") =>
  mode === unset ? null : mode === "day" ? day : mode;

/** The BNR rate of a day: undefined while it is looked up, null when it can't be had. */
function useRateOf(day: string | null): ExchangeRate | null | undefined {
  const [found, setFound] = useState<{ day: string; rate: ExchangeRate | null } | null>(null);
  useEffect(() => {
    if (!day) return;
    let cancelled = false;
    const show = (rate: ExchangeRate | null) => {
      if (!cancelled) setFound({ day, rate });
    };
    api<ExchangeRate | null>(`/api/v1/exchange-rate?date=${day}`).then(show, () => show(null));
    return () => {
      cancelled = true;
    };
  }, [day]);
  return found?.day === day ? found.rate : undefined;
}

/** Which day's BNR rate converts an amount between RON and EUR: today's, whatever the day, or that of a day the couple picks. */
export function RateEditor({
  name,
  rate,
  onChange,
  label,
  hint,
  canFollowItem = false,
}: {
  name: string;
  rate: RateDraft;
  onChange: (rate: RateDraft) => void;
  label: string;
  hint?: string;
  /** Offers the item's own rate too: for what is left to pay. */
  canFollowItem?: boolean;
}) {
  const viewOnly = useViewOnly();
  const { exchangeRate } = usePlanner();
  const today = todayIso();
  const day = rate.mode === "day" && rate.day && rate.day <= today ? rate.day : null;
  const ofDay = useRateOf(day);
  const shown = rate.mode === "day" ? ofDay : rate.mode === "today" ? exchangeRate : undefined;

  return (
    <div className="form-field is-wide" role="group" aria-labelledby={`${name}-label`}>
      <span id={`${name}-label`}>{label}</span>
      <div className="rate-row">
        <select
          name={`${name}_mode`}
          aria-label={label}
          disabled={viewOnly}
          value={rate.mode}
          onChange={(event) => onChange({ mode: event.target.value as RateDraft["mode"], day: rate.day || today })}
        >
          {canFollowItem && <option value="same">{t("The same rate as the price")}</option>}
          <option value="today">{t("Today's rate, updated daily")}</option>
          <option value="day">{t("The rate of a chosen day")}</option>
        </select>
        {rate.mode === "day" && (
          <input
            type="date"
            name={name}
            aria-label={t("{label}: day", { label })}
            required
            max={today}
            {...lockProps(viewOnly, viewOnly)}
            value={rate.day}
            onChange={(event) => onChange({ mode: "day", day: event.target.value })}
          />
        )}
      </div>
      <small className="rate-value" aria-live="polite">
        {shown
          ? rateNote(shown)
          : day && shown === null
            ? t("BNR's rate for that day isn't available yet. Today's rate is used until it is.")
            : null}
      </small>
      {hint && <small className="field-hint">{hint}</small>}
    </div>
  );
}
