"use client";

import type { CSSProperties } from "react";

import Link from "next/link";

import { buildExpenseReport, buildGiftSummary, buildPaymentReport, type PlannerData } from "@/lib/client/expenses";
import { daysUntil, dueLabel, formatDate, plural } from "@/lib/client/format";

import { usePlanner, type Currency } from "./PlannerContext";
import { usePlannerData } from "./usePlannerData";

const bar = (percent: number) => ({ "--bar-width": `${percent}%` }) as CSSProperties;

function ExpensesContent({ data }: { data: PlannerData }) {
  const { formatMoney, venueId, setVenueId, currency, setCurrency, exchangeRate } = usePlanner();
  const report = buildExpenseReport(data, venueId, formatMoney);
  const payments = buildPaymentReport(data, report);
  const gifts = buildGiftSummary(data, report);
  const maxAmount = Math.max(1, ...report.categories.map((category) => category.amount));
  const confirmedCount = data.guests.filter((guest) => guest.rsvp_status === "yes").length;
  const pricedLines = report.rows.filter((row) => row.amount != null).length;
  const rateNote =
    exchangeRate.source === "Frankfurter"
      ? `EUR/RON rate: 1 EUR = ${exchangeRate.rate.toFixed(4)} RON · Frankfurter · ${exchangeRate.date}`
      : `Exchange-rate provider unavailable; using fallback rate 1 EUR = ${exchangeRate.rate.toFixed(2)} RON.`;

  return (
    <>
      <div className="expense-total-panel">
        <div className="expense-total-copy">
          <p className="eyebrow">ESTIMATED TOTAL</p>
          <strong>{formatMoney(report.total)}</strong>
          <span>Known costs only; unpriced items are excluded.</span>
          <div className="currency-toggle" role="radiogroup" aria-label="Expense display currency">
            {(["RON", "EUR"] as Currency[]).map((option) => (
              <button key={option} type="button" role="radio" aria-checked={currency === option} onClick={() => setCurrency(option)}>
                {option}
              </button>
            ))}
          </div>
        </div>
        <label className="venue-picker">
          <span>Venue estimate</span>
          <select value={venueId} onChange={(event) => setVenueId(event.target.value)}>
            <option value="">No venue selected</option>
            {data.venues.map((venue) => (
              <option key={venue.id} value={String(venue.id)}>{venue.name}</option>
            ))}
          </select>
        </label>
      </div>

      <p className="calculation-note">
        {report.selectedVenue
          ? `Venue estimate uses ${confirmedCount} guests who replied yes. Drinks are priced per person${
              report.selectedVenue.drinks_price_mode === "average_per_person" ? " using an estimated average consumption" : " at the fixed open-bar rate"
            }.`
          : "No venue selected. Venue options are alternatives and are never added together."}
      </p>
      <p className={`exchange-rate-status${exchangeRate.source === "Fallback" ? " is-fallback" : ""}`} aria-live="polite">
        {rateNote}
      </p>

      {data.venues.length > 0 && (
        <section className="insight-panel venue-scenarios">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">VENUE OPTIONS · LIST ORDER</p>
              <h2>Compare estimates</h2>
            </div>
            <span>Only one option is included in the total.</span>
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
                    <span>Venue: {formatMoney(venueCost)} · Total with this venue: {formatMoney(scenario.total)}</span>
                  </div>
                  <button className="action-button" type="button" onClick={() => setVenueId(String(venue.id))}>
                    {selected ? "Selected" : "Use this venue"}
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <div className="metric-grid money-grid">
        <article className="metric-card metric-green">
          <span>Paid so far</span>
          <strong>{formatMoney(payments.totalPaid)}</strong>
          <small>Deposits and payments entered on vendors</small>
        </article>
        <article className="metric-card metric-coral">
          <span>Still to pay</span>
          <strong>{formatMoney(payments.totalRemaining)}</strong>
          <small>Priced items only</small>
        </article>
        <article className="metric-card metric-gold">
          <span>Gifts received</span>
          <strong>{formatMoney(gifts.total)}</strong>
          <small>{plural(gifts.givers, "guest")} with a gift recorded</small>
        </article>
        <article className={`metric-card ${gifts.balance >= 0 ? "metric-green" : ""}`}>
          <span>Gifts minus costs</span>
          <strong>{formatMoney(gifts.balance)}</strong>
          <small>{gifts.costPerGuest == null ? "No confirmed guests yet" : `${formatMoney(gifts.costPerGuest)} per confirmed guest`}</small>
        </article>
      </div>

      <section className="insight-panel expense-lines">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">WHAT IS OWED</p>
            <h2>Payments</h2>
          </div>
          <span>Enter what you paid and the next due date when editing a vendor.</span>
        </div>
        <div className="table-scroll">
          <table className="records-table expense-table payments-table">
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col">Next due</th>
                <th scope="col">Cost</th>
                <th scope="col">Paid</th>
                <th scope="col">Remaining</th>
              </tr>
            </thead>
            <tbody>
              {payments.lines.length ? (
                payments.lines.map((line) => {
                  const settled = line.remaining === 0;
                  const overdue = !settled && line.due_date != null && daysUntil(line.due_date) < 0;
                  return (
                    <tr key={`${line.resource}-${line.id}`} className={settled ? "is-done" : undefined}>
                      <td data-label="Item">
                        <Link className="item-link" href={`/${line.resource}`}>
                          <small>{line.category}</small>
                          {line.item}
                        </Link>
                      </td>
                      <td data-label="Next due">
                        {settled ? (
                          <span className="pay-badge is-paid">Paid</span>
                        ) : line.due_date ? (
                          <span className="due-cell">
                            {formatDate(line.due_date)}
                            <small className={overdue ? "is-overdue" : undefined}>{dueLabel(line.due_date)}</small>
                          </span>
                        ) : (
                          <span className="cell-muted">No date</span>
                        )}
                      </td>
                      <td data-label="Cost" className="amount-cell">{line.cost == null ? <span className="cell-muted">Not priced</span> : formatMoney(line.cost)}</td>
                      <td data-label="Paid" className="amount-cell">{formatMoney(line.paid)}</td>
                      <td data-label="Remaining" className="amount-cell">{line.remaining == null ? "—" : formatMoney(line.remaining)}</td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5} className="empty-table-cell">No vendors or items yet.</td>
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
              <p className="eyebrow">BY CATEGORY</p>
              <h2>Cost breakdown</h2>
            </div>
          </div>
          <div className="expense-breakdown">
            {report.categories.map((category) => (
              <div className="expense-category" key={category.name}>
                <div className="cost-label"><span>{category.name}</span><strong>{formatMoney(category.amount)}</strong></div>
                <div className="cost-track"><span style={bar((category.amount / maxAmount) * 100)} /></div>
              </div>
            ))}
          </div>
        </section>
        <section className="insight-panel expense-assumptions">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">HOW IT IS CALCULATED</p>
              <h2>Estimate basis</h2>
            </div>
          </div>
          <p>All entered prices are treated as RON. Attire, entertainment, and photo/video use each record&apos;s listed price. Decor multiplies unit price by quantity; missing quantity is treated as one.</p>
          <p>Venue menu rates multiply the standard and vegetarian yes RSVP counts. Drinks multiply the selected per-person rate by confirmed guests. Estimated average consumption is a planning guess; fixed open-bar pricing uses the contracted rate.</p>
          <p>Guests and tables have no direct expense fields. Their counts affect the optional venue estimate only.</p>
          <p>EUR equivalents divide the RON total by the latest EUR/RON rate; the exchange rate is shown above.</p>
        </section>
      </div>

      <section className="insight-panel expense-lines">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">ITEMIZED</p>
            <h2>Cost details</h2>
          </div>
          <span>{pricedLines} priced line items</span>
        </div>
        <div className="table-scroll">
          <table className="records-table expense-table">
            <thead>
              <tr>
                <th scope="col">Category</th>
                <th scope="col">Item</th>
                <th scope="col">Calculation</th>
                <th scope="col">Estimate</th>
              </tr>
            </thead>
            <tbody>
              {report.rows.length ? (
                report.rows.map((row, index) => (
                  <tr key={`${row.category}-${index}`}>
                    <td data-label="Category">{row.category}</td>
                    <td data-label="Item">{row.item}</td>
                    <td data-label="Calculation">{row.basis}</td>
                    <td data-label="Estimate" className="amount-cell">{row.amount == null ? <span className="cell-muted">Not priced</span> : formatMoney(row.amount)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="empty-table-cell">
                    No priced items yet. Add prices to attire, decor, entertainment, or photo + video records.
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
          <p className="eyebrow">COSTS, PAYMENTS AND GIFTS</p>
          <h1 id="expenses-title">Budget</h1>
          <p className="page-description">Estimated costs from your vendors and guest menus, what is paid, and what is still owed.</p>
        </div>
      </div>
      <div className="insight-content">
        {error ? <div className="report-error">{error}</div> : data ? <ExpensesContent data={data} /> : <div className="loading-state">Gathering the details...</div>}
      </div>
    </section>
  );
}
