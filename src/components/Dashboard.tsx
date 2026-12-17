"use client";

import Link from "next/link";
import type { CSSProperties } from "react";

import { buildExpenseReport, buildPaymentReport, type PlannerData } from "@/lib/client/expenses";
import { daysUntil, dueLabel, formatDate } from "@/lib/client/format";

import { usePlanner } from "./PlannerContext";
import { usePlannerData } from "./usePlannerData";

const bar = (percent: number) => ({ "--bar-width": `${percent}%` }) as CSSProperties;

function Metric({ label, value, detail, accent = "" }: { label: string; value: number; detail: string; accent?: string }) {
  return (
    <article className={`metric-card ${accent}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}

function DashboardContent({ data }: { data: PlannerData }) {
  const { formatMoney, venueId, setVenueId } = usePlanner();
  const { guests, tables, venues } = data;
  const confirmed = guests.filter((guest) => guest.rsvp_status === "yes");
  const declined = guests.filter((guest) => guest.rsvp_status === "no");
  const awaiting = guests.filter((guest) => guest.rsvp_status === "pending");
  const totalCapacity = tables.reduce((sum, table) => sum + Number(table.capacity || 0), 0);
  const assigned = guests.filter((guest) => guest.table_id != null);
  const tableIds = new Set(tables.map((table) => table.id));
  const needsTable = confirmed.filter((guest) => !tableIds.has(guest.table_id));
  const menuCounts = {
    standard: confirmed.filter((guest) => guest.menu_type === "standard").length,
    vegetarian: confirmed.filter((guest) => guest.menu_type === "vegetarian").length,
  };
  const report = buildExpenseReport(data, venueId, formatMoney);
  const maxCost = Math.max(1, ...report.categories.map((category) => category.amount));
  const yesShare = guests.length ? (confirmed.length / guests.length) * 100 : 0;

  // Open tasks and unpaid bills, soonest first.
  const payments = buildPaymentReport(data, report);
  const upcoming = [
    ...data.tasks
      .filter((task) => !task.done)
      .map((task) => ({ key: `task-${task.id}`, kind: "To-do", title: String(task.title), due: task.due_date as string | null, href: "/tasks" })),
    ...payments.lines
      .filter((line) => line.due_date && line.remaining !== 0)
      .map((line) => ({
        key: `pay-${line.resource}-${line.id}`,
        kind: "Payment",
        title: `${line.item}${line.remaining ? ` · ${formatMoney(line.remaining)}` : ""}`,
        due: line.due_date,
        href: "/expenses",
      })),
  ]
    .sort((a, b) => String(a.due ?? "9999").localeCompare(String(b.due ?? "9999")))
    .slice(0, 6);

  return (
    <>
      <div className="metric-grid">
        <Metric label="Guests on list" value={guests.length} detail="Across both sides" />
        <Metric label="RSVP yes" value={confirmed.length} detail={`${awaiting.length} awaiting a reply`} accent="metric-green" />
        <Metric label="Seat capacity" value={totalCapacity} detail={`${assigned.length} guests assigned to tables`} accent="metric-gold" />
        <Metric
          label="Needs a table"
          value={needsTable.length}
          detail="Confirmed guests without a valid table"
          accent={needsTable.length ? "metric-coral" : "metric-green"}
        />
      </div>

      <section className="insight-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">NEXT UP</p>
            <h2>Coming up</h2>
          </div>
          <Link href="/tasks">All tasks</Link>
        </div>
        {upcoming.length ? (
          <ul className="upcoming-list">
            {upcoming.map((item) => {
              const overdue = item.due != null && daysUntil(item.due) < 0;
              return (
                <li key={item.key}>
                  <Link href={item.href}>
                    <span className={`upcoming-kind kind-${item.kind === "To-do" ? "task" : "payment"}`}>{item.kind}</span>
                    <span className="upcoming-title">{item.title}</span>
                    <span className={`upcoming-due${overdue ? " is-overdue" : ""}`}>
                      {item.due ? `${formatDate(item.due)} · ${dueLabel(item.due)}` : "No date"}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="panel-empty">
            Nothing pending. <Link href="/tasks">Add a task</Link> or set payment due dates on your vendors.
          </p>
        )}
      </section>

      <div className="insight-grid">
        <section className="insight-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">SEATING</p>
              <h2>Table plan</h2>
            </div>
            <Link href="/seating">Seating plan</Link>
          </div>
          {tables.length ? (
            <div className="seat-list">
              {tables.map((table) => {
                const seated = assigned.filter((guest) => guest.table_id === table.id).length;
                const capacity = Number(table.capacity || 0);
                const available = table.available_seats ?? Math.max(0, capacity - seated);
                return (
                  <div className="seat-row" key={table.id}>
                    <div className="seat-label">
                      <strong>{table.name ? `Table ${table.id} · ${table.name}` : `Table ${table.id}`}</strong>
                      <span>{available} available · {seated} / {capacity} assigned</span>
                    </div>
                    <div className="seat-track"><span style={bar(capacity ? Math.min(100, (seated / capacity) * 100) : 0)} /></div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="panel-empty">No tables added yet.</p>
          )}
          {needsTable.length > 0 && (
            <p className="inline-notice">
              {needsTable.length} confirmed {needsTable.length === 1 ? "guest needs" : "guests need"} a table assignment.
            </p>
          )}
        </section>

        <section className="insight-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">GUEST DETAILS</p>
              <h2>RSVP summary</h2>
            </div>
            <Link href="/guests">View guests</Link>
          </div>
          <div className="mix-summary"><span>Yes responses</span><strong>{Math.round(yesShare)}%</strong></div>
          <div className="mix-track"><span style={bar(yesShare)} /></div>
          <div className="mix-list">
            {([["Yes", confirmed.length], ["No", declined.length], ["Awaiting reply", awaiting.length]] as const).map(([label, count]) => (
              <div className="mix-row" key={label}><span>{label}</span><strong>{count}</strong></div>
            ))}
          </div>
          <p className="menu-counts-label">Confirmed menu counts</p>
          <div className="mix-list">
            <div className="mix-row"><span>Standard menu</span><strong>{menuCounts.standard}</strong></div>
            <div className="mix-row"><span>Vegetarian menu</span><strong>{menuCounts.vegetarian}</strong></div>
          </div>
        </section>
      </div>

      <section className="insight-panel cost-overview">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">ONE VENUE SCENARIO</p>
            <h2>Estimated expenses</h2>
          </div>
          {venues.length > 0 && (
            <label className="dashboard-venue-picker">
              <span>Venue estimate · list order</span>
              <select value={venueId} onChange={(event) => setVenueId(event.target.value)}>
                {venues.map((venue) => (
                  <option key={venue.id} value={String(venue.id)}>{venue.name}</option>
                ))}
              </select>
            </label>
          )}
          <Link href="/expenses">Open report</Link>
        </div>
        <div className="cost-overview-grid">
          <div className="cost-total">
            <strong>{formatMoney(report.total)}</strong>
            <span>Known costs, including the selected venue</span>
            <small>
              {report.selectedVenue
                ? `Includes ${report.selectedVenue.name}; other venue options are not added.`
                : "No venue option is available; venue costs are excluded."}
            </small>
          </div>
          <div className="cost-list">
            {report.categories.map((category) => (
              <div className="cost-row" key={category.name}>
                <div className="cost-label"><span>{category.name}</span><strong>{formatMoney(category.amount)}</strong></div>
                <div className="cost-track"><span style={bar((category.amount / maxCost) * 100)} /></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="quick-links">
        <span>Plan</span>
        <Link href="/venues">Venues</Link>
        <Link href="/attires">Attire</Link>
        <Link href="/decorations">Decor</Link>
        <Link href="/entertainments">Entertainment</Link>
        <Link href="/photo-videos">Photo + video</Link>
      </div>
    </>
  );
}

export function Dashboard() {
  const { data, error } = usePlannerData();
  return (
    <section className="page-content insight-page" aria-labelledby="dashboard-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">THE WHOLE DAY, AT A GLANCE</p>
          <h1 id="dashboard-title">Dashboard</h1>
          <p className="page-description">A quick read on your guest list, seating, and estimated costs.</p>
        </div>
        <Link className="button button-primary" href="/seating">Seating plan</Link>
      </div>
      <div className="insight-content">
        {error ? <div className="report-error">{error}</div> : data ? <DashboardContent data={data} /> : <div className="loading-state">Gathering the details...</div>}
      </div>
    </section>
  );
}
