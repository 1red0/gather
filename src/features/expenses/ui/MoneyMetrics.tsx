"use client";

import { dueLabel, formatDate } from "@/shared/client/format";
import { t, tn } from "@/shared/i18n";
import { MetricCard } from "@/shared/ui/MetricCard";
import { usePlanner } from "@/shared/ui/PlannerContext";

import type { GiftSummary } from "../model/gift-summary";
import { nextPayment, type PaymentReport } from "../model/payment-report";

/** The payment that comes first, late ones included. */
function NextPayment({ payments }: { payments: PaymentReport }) {
  const { formatMoney } = usePlanner();
  const next = nextPayment(payments);
  if (!next) {
    return (
      <MetricCard art={2} icon="calendar" label={t("Next payment")} value="—" detail={t("Nothing with a due date")} />
    );
  }
  const { item, date, amount } = next;
  return (
    <MetricCard
      art={2}
      icon="calendar"
      label={t("Next payment")}
      value={amount === null ? formatDate(date) : formatMoney(amount)}
      detail={`${item}, ${formatDate(date)} (${dueLabel(date)})`}
      accent="metric-gold"
    />
  );
}

/** What is paid, what is left to pay, and what comes next. */
export function PaymentMetrics({ payments }: { payments: PaymentReport }) {
  const { formatMoney } = usePlanner();
  return (
    <div className="metric-grid money-grid payment-metrics">
      <MetricCard
        art={0}
        icon="check"
        label={t("Paid so far")}
        value={formatMoney(payments.totalPaid)}
        detail={t("Deposits and payments entered on vendors")}
        accent="metric-green"
      />
      <MetricCard
        art={1}
        icon="clock"
        label={t("Still to pay")}
        value={formatMoney(payments.totalRemaining)}
        detail={
          payments.lines.some((line) => line.confirmed_so_far !== null)
            ? t("Priced items only, for the guests confirmed so far")
            : t("Priced items only")
        }
        accent="metric-coral"
      />
      <NextPayment payments={payments} />
    </div>
  );
}

/** What the guests gave, and how it stands against the costs. */
export function GiftMetrics({ gifts }: { gifts: GiftSummary }) {
  const { formatMoney } = usePlanner();
  return (
    <div className="metric-grid money-grid gift-metrics">
      <MetricCard
        art={2}
        icon="favors"
        label={t("Gifts received")}
        value={formatMoney(gifts.total)}
        detail={tn(gifts.givers, "{n} guest with a gift recorded", "{n} guests with a gift recorded")}
        accent="metric-gold"
      />
      <MetricCard
        art={3}
        icon="balance"
        label={t("Gifts minus costs")}
        value={formatMoney(gifts.balance)}
        detail={
          gifts.costPerGuest == null
            ? t("No confirmed guests yet")
            : t("{amount} per confirmed guest", { amount: formatMoney(gifts.costPerGuest) })
        }
        accent={gifts.balance >= 0 ? "metric-green" : ""}
      />
    </div>
  );
}
