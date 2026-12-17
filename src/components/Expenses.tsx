"use client";

import { useState, type CSSProperties } from "react";

import Link from "next/link";

import { buildExpenseReport, buildGiftSummary, buildPaymentReport, type PlannerData } from "@/lib/client/expenses";
import { api } from "@/lib/client/api";
import { daysUntil, dueLabel, formatDate, todayIso } from "@/lib/client/format";
import { t, tn } from "@/lib/i18n";

import { longDate, type EventDetails } from "./EventInfo";
import { usePlanner, type Currency, type ExchangeRate } from "./PlannerContext";
import { useToast } from "./Toast";
import { usePlannerData } from "./usePlannerData";

const bar = (percent: number) => ({ "--bar-width": `${percent}%` }) as CSSProperties;

function rateNoteText(exchangeRate: ExchangeRate): string {
  return exchangeRate.source === "Frankfurter"
    ? t("EUR/RON rate: 1 EUR = {rate} RON · Frankfurter · {date}", { rate: exchangeRate.rate.toFixed(4), date: String(exchangeRate.date) })
    : t("Exchange-rate provider unavailable; using fallback rate 1 EUR = {rate} RON.", { rate: exchangeRate.rate.toFixed(2) });
}

/** Downloads the budget as it is shown (venue, currency, language) as a PDF. */
function ExportPdfButton({ data }: { data: PlannerData | null }) {
  const { venueId, exchangeRate } = usePlanner();
  const showToast = useToast();
  const [busy, setBusy] = useState(false);

  const exportPdf = async () => {
    if (!data) return;
    setBusy(true);
    try {
      // Loaded on demand: the PDF library is only needed for this button.
      const [{ downloadExpensesPdf, formatRon }, event] = await Promise.all([
        import("@/lib/client/expenses-pdf"),
        // Only for the header; the export works without it.
        api<EventDetails>("/api/v1/event").catch(() => null),
      ]);
      // The PDF shows RON and EUR side by side, whatever the page shows.
      const report = buildExpenseReport(data, venueId, formatRon);
      const payments = buildPaymentReport(data, report);
      const place = [event?.location_name, event?.location_address].filter(Boolean).join(", ");
      const when = [event?.event_date ? longDate(event.event_date) : null, event?.event_time ? t("at {time}", { time: event.event_time }) : null]
        .filter(Boolean)
        .join(" ");
      await downloadExpensesPdf({
        report,
        payments,
        gifts: buildGiftSummary(data, report),
        ronPerEur: exchangeRate.rate,
        confirmedCount: data.guests.filter((guest) => guest.rsvp_status === "yes").length,
        rateNote: rateNoteText(exchangeRate),
        eventLine: [when, place].filter(Boolean).join(" · ") || null,
        generatedOn: todayIso(),
      });
    } catch (error) {
      console.error("PDF export failed:", error);
      showToast(t("Could not create the PDF. Please try again."), true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="heading-actions no-print">
      <button className="button button-primary" type="button" disabled={!data || busy} onClick={exportPdf}>
        {busy ? t("Creating PDF...") : t("Export PDF")}
      </button>
    </div>
  );
}

function ExpensesContent({ data }: { data: PlannerData }) {
  const { formatMoney, venueId, setVenueId, currency, setCurrency, exchangeRate } = usePlanner();
  const report = buildExpenseReport(data, venueId, formatMoney);
  const payments = buildPaymentReport(data, report);
  const gifts = buildGiftSummary(data, report);
  const maxAmount = Math.max(1, ...report.categories.map((category) => category.amount));
  const confirmedCount = data.guests.filter((guest) => guest.rsvp_status === "yes").length;
  const pricedLines = report.rows.filter((row) => row.amount != null).length;
  const rateNote = rateNoteText(exchangeRate);

  return (
    <>
      <div className="expense-total-panel">
        <div className="expense-total-copy">
          <p className="eyebrow">{t("ESTIMATED TOTAL")}</p>
          <strong>{formatMoney(report.total)}</strong>
          <span>{t("Known costs only; unpriced items are excluded.")}</span>
          <div className="currency-toggle" role="radiogroup" aria-label={t("Expense display currency")}>
            {(["RON", "EUR"] as Currency[]).map((option) => (
              <button key={option} type="button" role="radio" aria-checked={currency === option} onClick={() => setCurrency(option)}>
                {option}
              </button>
            ))}
          </div>
        </div>
        <label className="venue-picker">
          <span>{t("Venue estimate")}</span>
          <select value={venueId} onChange={(event) => setVenueId(event.target.value)}>
            <option value="">{t("No venue selected")}</option>
            {data.venues.map((venue) => (
              <option key={venue.id} value={String(venue.id)}>{venue.name}</option>
            ))}
          </select>
        </label>
      </div>

      <p className="calculation-note">
        {report.selectedVenue
          ? `${t("Venue estimate uses {n} guests who replied yes.", { n: confirmedCount })} ${
              report.selectedVenue.drinks_price_mode === "average_per_person"
                ? t("Drinks are priced per person using an estimated average consumption.")
                : t("Drinks are priced per person at the fixed open-bar rate.")
            }`
          : t("No venue selected. Venue options are alternatives and are never added together.")}
      </p>
      <p className={`exchange-rate-status${exchangeRate.source === "Fallback" ? " is-fallback" : ""}`} aria-live="polite">
        {rateNote}
      </p>

      {data.venues.length > 0 && (
        <section className="insight-panel venue-scenarios">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">{t("VENUE OPTIONS · LIST ORDER")}</p>
              <h2>{t("Compare estimates")}</h2>
            </div>
            <span>{t("Only one option is included in the total.")}</span>
          </div>
          <div className="venue-scenario-list">
            {data.venues.map((venue) => {
              const scenario = buildExpenseReport(data, String(venue.id), formatMoney);
              const venueCost = scenario.categories.find((category) => category.name === "Venue")?.amount ?? 0;
              const selected = String(venue.id) === venueId;
              return (
                <article key={venue.id} className={`venue-scenario${selected ? " is-selected" : ""}`}>
                  <div>
                    <strong>{venue.name}</strong>
                    <span>{t("Venue: {cost} · Total with this venue: {total}", { cost: formatMoney(venueCost), total: formatMoney(scenario.total) })}</span>
                  </div>
                  <button className="action-button" type="button" onClick={() => setVenueId(String(venue.id))}>
                    {selected ? t("Selected") : t("Use this venue")}
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <div className="metric-grid money-grid">
        <article className="metric-card metric-green">
          <span>{t("Paid so far")}</span>
          <strong>{formatMoney(payments.totalPaid)}</strong>
          <small>{t("Deposits and payments entered on vendors")}</small>
        </article>
        <article className="metric-card metric-coral">
          <span>{t("Still to pay")}</span>
          <strong>{formatMoney(payments.totalRemaining)}</strong>
          <small>{t("Priced items only")}</small>
        </article>
        <article className="metric-card metric-gold">
          <span>{t("Gifts received")}</span>
          <strong>{formatMoney(gifts.total)}</strong>
          <small>{tn(gifts.givers, "{n} guest with a gift recorded", "{n} guests with a gift recorded")}</small>
        </article>
        <article className={`metric-card ${gifts.balance >= 0 ? "metric-green" : ""}`}>
          <span>{t("Gifts minus costs")}</span>
          <strong>{formatMoney(gifts.balance)}</strong>
          <small>
            {gifts.costPerGuest == null ? t("No confirmed guests yet") : t("{amount} per confirmed guest", { amount: formatMoney(gifts.costPerGuest) })}
          </small>
        </article>
      </div>

      <section className="insight-panel expense-lines">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">{t("WHAT IS OWED")}</p>
            <h2>{t("Payments")}</h2>
          </div>
          <span>{t("Enter what you paid and the next due date when editing a vendor.")}</span>
        </div>
        <div className="table-scroll">
          <table className="records-table expense-table payments-table">
            <thead>
              <tr>
                <th scope="col">{t("Item")}</th>
                <th scope="col">{t("Next due")}</th>
                <th scope="col">{t("Cost")}</th>
                <th scope="col">{t("Paid")}</th>
                <th scope="col">{t("Remaining")}</th>
              </tr>
            </thead>
            <tbody>
              {payments.lines.length ? (
                payments.lines.map((line) => {
                  const settled = line.remaining === 0;
                  const overdue = !settled && line.due_date != null && daysUntil(line.due_date) < 0;
                  return (
                    <tr key={`${line.resource}-${line.id}`} className={settled ? "is-done" : undefined}>
                      <td data-label={t("Item")}>
                        <Link className="item-link" href={`/${line.resource}`}>
                          <small>{t(line.category)}</small>
                          {line.item}
                        </Link>
                      </td>
                      <td data-label={t("Next due")}>
                        {settled ? (
                          <span className="pay-badge is-paid">{t("Paid")}</span>
                        ) : line.due_date ? (
                          <span className="due-cell">
                            {formatDate(line.due_date)}
                            <small className={overdue ? "is-overdue" : undefined}>{dueLabel(line.due_date)}</small>
                          </span>
                        ) : (
                          <span className="cell-muted">{t("No date")}</span>
                        )}
                      </td>
                      <td data-label={t("Cost")} className="amount-cell">{line.cost == null ? <span className="cell-muted">{t("Not priced")}</span> : formatMoney(line.cost)}</td>
                      <td data-label={t("Paid")} className="amount-cell">{formatMoney(line.paid)}</td>
                      <td data-label={t("Remaining")} className="amount-cell">{line.remaining == null ? "—" : formatMoney(line.remaining)}</td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5} className="empty-table-cell">{t("No vendors or items yet.")}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <div className="insight-grid expense-grid">
        <section className="insight-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">{t("BY CATEGORY")}</p>
              <h2>{t("Cost breakdown")}</h2>
            </div>
          </div>
          <div className="expense-breakdown">
            {report.categories.map((category) => (
              <div className="expense-category" key={category.name}>
                <div className="cost-label"><span>{t(category.name)}</span><strong>{formatMoney(category.amount)}</strong></div>
                <div className="cost-track"><span style={bar((category.amount / maxAmount) * 100)} /></div>
              </div>
            ))}
          </div>
        </section>
        <section className="insight-panel expense-assumptions">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">{t("HOW IT IS CALCULATED")}</p>
              <h2>{t("Estimate basis")}</h2>
            </div>
          </div>
          <p>{t("All entered prices are treated as RON. Attire, entertainment, and photo/video use each record's listed price. Decor multiplies unit price by quantity; missing quantity is treated as one.")}</p>
          <p>{t("Venue menu rates multiply the standard and vegetarian yes RSVP counts. Drinks multiply the selected per-person rate by confirmed guests. Estimated average consumption is a planning guess; fixed open-bar pricing uses the contracted rate.")}</p>
          <p>{t("Guests and tables have no direct expense fields. Their counts affect the optional venue estimate only.")}</p>
          <p>{t("EUR equivalents divide the RON total by the latest EUR/RON rate; the exchange rate is shown above.")}</p>
        </section>
      </div>

      <section className="insight-panel expense-lines">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">{t("ITEMIZED")}</p>
            <h2>{t("Cost details")}</h2>
          </div>
          <span>{tn(pricedLines, "{n} priced line item", "{n} priced line items")}</span>
        </div>
        <div className="table-scroll">
          <table className="records-table expense-table">
            <thead>
              <tr>
                <th scope="col">{t("Category")}</th>
                <th scope="col">{t("Item")}</th>
                <th scope="col">{t("Calculation")}</th>
                <th scope="col">{t("Estimate")}</th>
              </tr>
            </thead>
            <tbody>
              {report.rows.length ? (
                report.rows.map((row, index) => (
                  <tr key={`${row.category}-${index}`}>
                    <td data-label={t("Category")}>{t(row.category)}</td>
                    <td data-label={t("Item")}>{row.item}</td>
                    <td data-label={t("Calculation")}>{row.basis}</td>
                    <td data-label={t("Estimate")} className="amount-cell">
                      {row.amount == null ? <span className="cell-muted">{t("Not priced")}</span> : formatMoney(row.amount)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="empty-table-cell">
                    {t("No priced items yet. Add prices to attire, decor, entertainment, or photo + video records.")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

export function Expenses() {
  const { data, error } = usePlannerData();
  return (
    <section className="page-content insight-page" aria-labelledby="expenses-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("COSTS, PAYMENTS AND GIFTS")}</p>
          <h1 id="expenses-title">{t("Budget")}</h1>
          <p className="page-description">{t("Estimated costs from your vendors and guest menus, what is paid, and what is still owed.")}</p>
        </div>
        <ExportPdfButton data={data} />
      </div>
      <div className="insight-content">
        {error ? <div className="report-error">{error}</div> : data ? <ExpensesContent data={data} /> : <div className="loading-state">{t("Gathering the details...")}</div>}
      </div>
    </section>
  );
}
