"use client";

import Link from "next/link";
import type { CSSProperties } from "react";

import { buildExpenseReport, buildPaymentReport, type PlannerData } from "@/lib/client/expenses";
import { childrenOf, describeChildMenus, menuCounts, seatsFor } from "@/lib/client/seating";
import { daysUntil, dueLabel, formatDate } from "@/lib/client/format";
import { t, tn } from "@/lib/i18n";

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
  const { formatMoney } = usePlanner();
  const { guests, tables } = data;
  const confirmed = guests.filter((guest) => guest.rsvp_status === "yes");
  const declined = guests.filter((guest) => guest.rsvp_status === "no");
  const awaiting = guests.filter((guest) => guest.rsvp_status === "pending");
  const totalCapacity = tables.reduce((sum, table) => sum + Number(table.capacity || 0), 0);
  const assigned = guests.filter((guest) => guest.table_id != null);
  const tableIds = new Set(tables.map((table) => table.id));
  const needsTable = confirmed.filter((guest) => !tableIds.has(guest.table_id));
  // Menus for everyone who confirmed, their children's included.
  const menus = menuCounts(confirmed);
  // Children are not on the list but come with their guest and take seats.
  const childrenComing = confirmed.reduce((sum, guest) => sum + childrenOf(guest), 0);
  const withChildren = guests.filter((guest) => childrenOf(guest) > 0).sort((a, b) => childrenOf(b) - childrenOf(a) || String(a.name).localeCompare(String(b.name)));
  const report = buildExpenseReport(data, formatMoney);
  const maxCost = Math.max(1, ...report.categories.map((category) => category.amount));
  const yesShare = guests.length ? (confirmed.length / guests.length) * 100 : 0;

  // Open tasks and unpaid bills, soonest first.
  const payments = buildPaymentReport(data, report);
  const upcoming = [
    ...data.tasks
      .filter((task) => !task.done)
      .map((task) => ({ key: `task-${task.id}`, kind: "task", title: String(task.title), due: task.due_date as string | null, href: "/tasks" })),
    ...payments.lines
      .filter((line) => line.due_date && line.status !== "paid")
      .map((line) => ({
        key: `pay-${line.resource}-${line.id}`,
        kind: "payment",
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
        <Metric label={t("Guests on list")} value={guests.length} detail={t("Across both sides")} />
        <Metric
          label={t("RSVP yes")}
          value={confirmed.length}
          detail={`${childrenComing ? `${tn(childrenComing, "+{n} child", "+{n} children")} · ` : ""}${t("{n} awaiting a reply", { n: awaiting.length })}`}
          accent="metric-green"
        />
        <Metric
          label={t("Seat capacity")}
          value={totalCapacity}
          detail={tn(seatsFor(assigned), "{n} seat assigned at tables", "{n} seats assigned at tables")}
          accent="metric-gold"
        />
        <Metric
          label={t("Needs a table")}
          value={needsTable.length}
          detail={t("Confirmed guests without a valid table")}
          accent={needsTable.length ? "metric-coral" : "metric-green"}
        />
      </div>

      <section className="insight-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">{t("NEXT UP")}</p>
            <h2>{t("Coming up")}</h2>
          </div>
          <Link href="/tasks">{t("All tasks")}</Link>
        </div>
        {upcoming.length ? (
          <ul className="upcoming-list">
            {upcoming.map((item) => {
              const overdue = item.due != null && daysUntil(item.due) < 0;
              return (
                <li key={item.key}>
                  <Link href={item.href}>
                    <span className={`upcoming-kind kind-${item.kind}`}>{item.kind === "task" ? t("To-do") : t("Payment")}</span>
                    <span className="upcoming-title">{item.title}</span>
                    <span className={`upcoming-due${overdue ? " is-overdue" : ""}`}>
                      {item.due ? `${formatDate(item.due)} · ${dueLabel(item.due)}` : t("No date")}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="panel-empty">
            {t("Nothing pending.")} <Link href="/tasks">{t("Add a task")}</Link> {t("or set payment due dates on your vendors.")}
          </p>
        )}
      </section>

      <div className="insight-grid">
        <section className="insight-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">{t("SEATING")}</p>
              <h2>{t("Table plan")}</h2>
            </div>
            <Link href="/seating">{t("Seating plan")}</Link>
          </div>
          {tables.length ? (
            <div className="seat-list">
              {tables.map((table) => {
                const seated = seatsFor(assigned.filter((guest) => guest.table_id === table.id));
                const capacity = Number(table.capacity || 0);
                const available = table.available_seats ?? Math.max(0, capacity - seated);
                return (
                  <div className="seat-row" key={table.id}>
                    <div className="seat-label">
                      <strong>{table.name ? `${t("Table {id}", { id: table.id })} · ${table.name}` : t("Table {id}", { id: table.id })}</strong>
                      <span>{t("{available} available · {seated} / {capacity} assigned", { available, seated, capacity })}</span>
                    </div>
                    <div className="seat-track"><span style={bar(capacity ? Math.min(100, (seated / capacity) * 100) : 0)} /></div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="panel-empty">{t("No tables added yet.")}</p>
          )}
          {needsTable.length > 0 && (
            <p className="inline-notice">
              {tn(needsTable.length, "{n} confirmed guest needs a table assignment.", "{n} confirmed guests need a table assignment.")}
            </p>
          )}
        </section>

        <section className="insight-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">{t("GUEST DETAILS")}</p>
              <h2>{t("RSVP summary")}</h2>
            </div>
            <Link href="/guests">{t("View guests")}</Link>
          </div>
          <div className="mix-summary"><span>{t("Yes responses")}</span><strong>{Math.round(yesShare)}%</strong></div>
          <div className="mix-track"><span style={bar(yesShare)} /></div>
          <div className="mix-list">
            {([["Yes", confirmed.length], ["No", declined.length], ["Awaiting reply", awaiting.length]] as const).map(([label, count]) => (
              <div className="mix-row" key={label}><span>{t(label)}</span><strong>{count}</strong></div>
            ))}
          </div>
          <p className="menu-counts-label">{t("Confirmed menu counts")}</p>
          <div className="mix-list">
            <div className="mix-row"><span>{t("Standard menu")}</span><strong>{menus.standard}</strong></div>
            <div className="mix-row"><span>{t("Vegetarian menu")}</span><strong>{menus.vegetarian}</strong></div>
            <div className="mix-row"><span>{t("Children's menu")}</span><strong>{menus.child}</strong></div>
            <div className="mix-row"><span>{t("Children coming")}</span><strong>{childrenComing}</strong></div>
            <div className="mix-row"><span>{t("Seats for confirmed guests")}</span><strong>{confirmed.length + childrenComing}</strong></div>
          </div>
          {withChildren.length > 0 && (
            <>
              <p className="menu-counts-label">{t("Children per invitation")}</p>
              <div className="mix-list">
                {withChildren.map((guest) => (
                  <div className="mix-row" key={guest.id}>
                    <span>
                      {guest.name}
                      {guest.rsvp_status !== "yes" && <small className="cell-muted"> · {t(guest.rsvp_status === "no" ? "No" : "Awaiting reply")}</small>}
                      <small className="cell-muted"> · {describeChildMenus(guest)}</small>
                    </span>
                    <strong>{childrenOf(guest)}</strong>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      <section className="insight-panel cost-overview">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">{t("ALL VENUES INCLUDED")}</p>
            <h2>{t("Estimated expenses")}</h2>
          </div>
          <Link href="/expenses">{t("Open report")}</Link>
        </div>
        <div className="cost-overview-grid">
          <div className="cost-total">
            <strong>{formatMoney(report.total)}</strong>
            <span>{t("Known costs, including every venue")}</span>
            <small>
              {report.venues.length
                ? t("Includes {venues}.", { venues: report.venues.map(({ venue }) => venue.name).join(", ") })
                : t("No venues yet; venue costs are excluded.")}
            </small>
          </div>
          <div className="cost-list">
            {report.categories.map((category) => (
              <div className="cost-row" key={category.name}>
                <div className="cost-label"><span>{t(category.name)}</span><strong>{formatMoney(category.amount)}</strong></div>
                <div className="cost-track"><span style={bar((category.amount / maxCost) * 100)} /></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="quick-links">
        <span>{t("Plan")}</span>
        <Link href="/venues">{t("Venues")}</Link>
        <Link href="/attires">{t("Attire")}</Link>
        <Link href="/decorations">{t("Decor")}</Link>
        <Link href="/entertainments">{t("Entertainment")}</Link>
        <Link href="/photo-videos">{t("Photo + video")}</Link>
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
          <p className="eyebrow">{t("THE WHOLE DAY, AT A GLANCE")}</p>
          <h1 id="dashboard-title">{t("Dashboard")}</h1>
          <p className="page-description">{t("A quick read on your guest list, seating, and estimated costs.")}</p>
        </div>
        <Link className="button button-primary" href="/seating">{t("Seating plan")}</Link>
      </div>
      <div className="insight-content">
        {error ? <div className="report-error">{error}</div> : data ? <DashboardContent data={data} /> : <div className="loading-state">{t("Gathering the details...")}</div>}
      </div>
    </section>
  );
}
