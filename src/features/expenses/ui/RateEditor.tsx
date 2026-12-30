"use client";

import { useCallback } from "react";

import { api } from "@/shared/client/api";
import { todayIso } from "@/shared/client/format";
import type { ExchangeRate } from "@/shared/domain/currency";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { t } from "@/shared/i18n";
import { DateInput } from "@/shared/ui/DateInput";
import { rateNote, usePlanner } from "@/shared/ui/PlannerContext";
import { lockProps, useViewOnly } from "@/shared/ui/ViewOnly";

import type { RateDraft } from "../model/rate-drafts";

/** The BNR rate of a day: undefined while it is looked up, null when it can't be had. */
function useRateOf(day: string | null): ExchangeRate | null | undefined {
  const load = useCallback(
    async () => ({
      day,
      rate: await api<ExchangeRate | null>(`/api/v1/exchange-rate?date=${day}`).catch(() => null),
    }),
    [day],
  );
  const { data: found } = useLoaded(day ? load : null);
  return found?.day === day ? found.rate : undefined;
}

/** The rate itself, or that the chosen day has none yet. */
function RateValue({ shown, missing }: { shown: ExchangeRate | null | undefined; missing: boolean }) {
  if (shown) return rateNote(shown);
  return missing ? t("BNR's rate for that day isn't available yet. Today's rate is used until it is.") : null;
}

/** The chosen day, once it is one that can have a rate. */
const pastDay = ({ mode, day }: RateDraft, today: string): string | null =>
  mode === "day" && day && day <= today ? day : null;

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
  hint?: string | undefined;
  /** Offers the item's own rate too: for what is left to pay. */
  canFollowItem?: boolean;
}) {
  const viewOnly = useViewOnly();
  const { exchangeRate } = usePlanner();
  const today = todayIso();
  const day = pastDay(rate, today);
  const ofDay = useRateOf(day);
  const todays = rate.mode === "today" ? exchangeRate : undefined;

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
          <DateInput
            name={name}
            aria-label={t("{label}: day", { label })}
            required
            max={today}
            {...lockProps(viewOnly, viewOnly)}
            value={rate.day}
            onChange={(day) => onChange({ mode: "day", day })}
          />
        )}
      </div>
      <small className="rate-value" aria-live="polite">
        <RateValue shown={rate.mode === "day" ? ofDay : todays} missing={day !== null && ofDay === null} />
      </small>
      {hint && <small className="field-hint">{hint}</small>}
    </div>
  );
}
