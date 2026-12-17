"use client";

import type { CSSProperties } from "react";

import { buildExpenseReport, type PlannerData } from "@/lib/client/expenses";

import { usePlanner, type Currency } from "./PlannerContext";
import { usePlannerData } from "./usePlannerData";

const bar = (percent: number) => ({ "--bar-width": `${percent}%` }) as CSSProperties;

function ExpensesContent({ data }: { data: PlannerData }) {
  const { formatMoney, venueId, setVenueId, currency, setCurrency, exchangeRate } = usePlanner();
  const report = buildExpenseReport(data, venueId, formatMoney);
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
                    <td>{row.category}</td>
                    <td>{row.item}</td>
                    <td>{row.basis}</td>
                    <td className="amount-cell">{row.amount == null ? <span className="cell-muted">Not priced</span> : formatMoney(row.amount)}</td>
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
          <p className="eyebrow">A WORKING ESTIMATE, NOT A BOOKING LEDGER</p>
          <h1 id="expenses-title">Expenses</h1>
          <p className="page-description">Costs calculated from the items, vendors, and guest menu counts you have entered.</p>
        </div>
      </div>
      <div className="insight-content">
        {error ? <div className="report-error">{error}</div> : data ? <ExpensesContent data={data} /> : <div className="loading-state">Gathering the details...</div>}
      </div>
    </section>
  );
}
