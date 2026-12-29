"use client";

import type { Guest, SeatingTable, PlannerData } from "@/lib/domain/records";
import { useState } from "react";

import { dataInRon, readyToPrice } from "@/lib/client/item-money";
import { buildExpenseReport, buildPaymentReport } from "@/lib/client/expenses";
import { api } from "@/lib/client/api";
import { buildChildrenReport, parentNames } from "@/lib/client/children-report";
import {
  countPeople,
  describeChildMenus,
  describePeople,
  menuCounts,
  placeHeadcounts,
  seatsFor,
  tableTitle,
  tableTitleById,
  type PeopleCount,
  type Place,
} from "@/lib/client/seating";
import { daysUntil, dueLabel, formatDate, todayIso } from "@/lib/client/format";
import { FALLBACK_RATE } from "@/lib/domain/currency";
import { t, tn } from "@/lib/i18n";

import { DownloadCsvLink, nothingToDownload } from "./DownloadCsvLink";
import { eventLine, PlaceIcon, type EventDetails } from "./EventInfo";
import { CATEGORY_ICON, NavIcon } from "./Icons";
import { CostShare, NumberArt, TableFill, YesShare } from "./Look";
import { MenuIcon } from "./MenuIcon";
import { usePlanner } from "./PlannerContext";
import { PlannerLink } from "./PlannerLink";
import { useToast } from "./Toast";
import { usePlannerData } from "./usePlannerData";
import { BudgetLine } from "./WeddingBudget";
import { Loading } from "./Loading";
import { PageTitle, PanelTitle } from "./PageTitle";

function Metric({
  icon,
  label,
  value,
  detail,
  art,
  accent = "",
}: {
  icon: string;
  label: string;
  value: number;
  detail: string;
  art: number;
  accent?: string;
}) {
  return (
    <article className={`metric-card ${accent}`}>
      <span>
        <NavIcon name={icon} />
        {label}
      </span>
      <strong>{value}</strong>
      <small>{detail}</small>
      <NumberArt kind={art} />
    </article>
  );
}

function DashboardContent({ data }: { data: PlannerData }) {
  const { currency, formatMoney, exchangeRate } = usePlanner();
  const { guests, tables } = data;
  const confirmed = guests.filter((guest) => guest.rsvp_status === "yes");
  const declined = guests.filter((guest) => guest.rsvp_status === "no");
  const awaiting = guests.filter((guest) => guest.rsvp_status === "pending");
  const totalCapacity = tables.reduce((sum, table) => sum + (table.capacity || 0), 0);
  const assigned = guests.filter((guest) => guest.table_id != null);
  const tableIds = new Set(tables.map((table) => table.id));
  const needsTable = confirmed.filter((guest) => guest.table_id === null || !tableIds.has(guest.table_id));
  // Menus for everyone who confirmed, their children's included.
  const menus = menuCounts(confirmed);
  // Children are not on the list, but they count as guests: they come with their parents and take seats.
  const everyone = countPeople(guests);
  const coming = countPeople(confirmed);
  const notComing = countPeople(declined);
  const notReplied = countPeople(awaiting);
  const priced = dataInRon(data, exchangeRate?.rate ?? FALLBACK_RATE.rate, currency);
  const report = buildExpenseReport(priced, formatMoney);
  const maxCost = Math.max(1, ...report.categories.map((category) => category.amount));
  const yesShare = everyone.total ? (coming.total / everyone.total) * 100 : 0;

  // Open tasks and unpaid bills, soonest first.
  const payments = buildPaymentReport(priced, report);
  const upcoming = [
    ...data.tasks
      .filter((task) => !task.done)
      .map((task) => ({
        key: `task-${task.id}`,
        kind: "task",
        title: task.title,
        due: task.due_date,
        href: "/tasks",
      })),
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
    .sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"))
    .slice(0, 6);

  return (
    <>
      <div className="metric-grid">
        <Metric art={0} icon="guests" label={t("Guests")} value={everyone.total} detail={describePeople(everyone)} />
        <Metric
          art={1}
          icon="check"
          label={t("RSVP yes")}
          value={coming.total}
          detail={`${describePeople(coming)} · ${t("{n} awaiting a reply", { n: notReplied.total })}`}
          accent="metric-green"
        />
        <Metric
          art={2}
          icon="furniture"
          label={t("Seat capacity")}
          value={totalCapacity}
          detail={tn(seatsFor(assigned), "{n} seat assigned at tables", "{n} seats assigned at tables")}
          accent="metric-gold"
        />
        <Metric
          art={3}
          icon="seating"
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
            <PanelTitle icon="event">{t("Coming up")}</PanelTitle>
          </div>
          <PlannerLink href="/tasks">{t("All tasks")}</PlannerLink>
        </div>
        {upcoming.length ? (
          <ul className="upcoming-list">
            {upcoming.map((item) => {
              const overdue = item.due != null && daysUntil(item.due) < 0;
              return (
                <li key={item.key}>
                  <PlannerLink href={item.href}>
                    <span className={`upcoming-kind kind-${item.kind}`}>
                      {item.kind === "task" ? t("To-do") : t("Payment")}
                    </span>
                    <span className="upcoming-title">{item.title}</span>
                    <span className={`upcoming-due${overdue ? " is-overdue" : ""}`}>
                      {item.due ? `${formatDate(item.due)} · ${dueLabel(item.due)}` : t("No date")}
                    </span>
                  </PlannerLink>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="panel-empty">
            {t("Nothing pending.")} <PlannerLink href="/tasks">{t("Add a task")}</PlannerLink>{" "}
            {t("or set payment due dates on your vendors.")}
          </p>
        )}
      </section>

      <div className="insight-grid">
        <section className="insight-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">{t("SEATING")}</p>
              <PanelTitle icon="plan">{t("Table plan")}</PanelTitle>
            </div>
            <PlannerLink href="/seating">{t("Tables & seating")}</PlannerLink>
          </div>
          {tables.length ? (
            <div className="seat-list">
              {tables.map((table) => {
                const seated = seatsFor(assigned.filter((guest) => guest.table_id === table.id));
                const capacity = table.capacity || 0;
                const available = table.available_seats ?? Math.max(0, capacity - seated);
                return (
                  <div className="seat-row" key={table.id}>
                    <div className="seat-label">
                      <strong>{tableTitle(table)}</strong>
                      <span>
                        {t("{available} available · {seated} / {capacity} assigned", { available, seated, capacity })}
                      </span>
                    </div>
                    <TableFill capacity={capacity} taken={seated} />
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="panel-empty">{t("No tables added yet.")}</p>
          )}
          {needsTable.length > 0 && (
            <p className="inline-notice">
              {tn(
                needsTable.length,
                "{n} confirmed guest needs a table assignment.",
                "{n} confirmed guests need a table assignment.",
              )}
            </p>
          )}
        </section>

        <section className="insight-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">{t("GUEST DETAILS")}</p>
              <PanelTitle icon="invitations">{t("RSVP summary")}</PanelTitle>
            </div>
            <PlannerLink href="/guests">{t("View guests")}</PlannerLink>
          </div>
          <YesShare percent={yesShare} />
          <div className="mix-list">
            {(
              [
                ["Yes", coming, "check"],
                ["No", notComing, "close"],
                ["Awaiting reply", notReplied, "clock"],
              ] as const
            ).map(([label, people, icon]) => (
              <div className="mix-row" key={label}>
                <span>
                  <NavIcon name={icon} />
                  {t(label)}
                  {people.children > 0 && <small className="cell-muted"> · {describePeople(people)}</small>}
                </span>
                <strong>{people.total}</strong>
              </div>
            ))}
          </div>
          <p className="menu-counts-label">{t("Confirmed menu counts")}</p>
          <div className="mix-list">
            <div className="mix-row">
              <span>
                <MenuIcon kind="standard" />
                {t("Standard menu")}
              </span>
              <strong>{menus.standard}</strong>
            </div>
            <div className="mix-row">
              <span>
                <MenuIcon kind="vegetarian" />
                {t("Vegetarian menu")}
              </span>
              <strong>{menus.vegetarian}</strong>
            </div>
            <div className="mix-row">
              <span>
                <MenuIcon kind="standard" />
                {t("Children's standard menu")}
              </span>
              <strong>{menus.child}</strong>
            </div>
            <div className="mix-row">
              <span>
                <MenuIcon kind="vegetarian" />
                {t("Children's vegetarian menu")}
              </span>
              <strong>{menus.childVegetarian}</strong>
            </div>
            {report.teamMenus.total > 0 && (
              <div className="mix-row">
                <span>
                  <NavIcon name="tableware" />
                  {t("Vendor team menus")}
                  <small className="cell-muted team-menus">
                    <span className="menu-with-icon">
                      <MenuIcon kind="standard" />
                      {t("{n} standard", { n: report.teamMenus.standard })}
                    </span>
                    <span className="menu-with-icon">
                      <MenuIcon kind="vegetarian" />
                      {t("{n} vegetarian", { n: report.teamMenus.vegetarian })}
                    </span>
                  </small>
                </span>
                <strong>{report.teamMenus.total}</strong>
              </div>
            )}
          </div>
        </section>
      </div>

      <PlacesPanel guests={guests} />

      <ChildrenPanel guests={guests} tables={tables} />

      <section className="insight-panel cost-overview">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">{t("ONE VENUE OF EACH TYPE")}</p>
            <PanelTitle icon="expenses">{t("Estimated expenses")}</PanelTitle>
          </div>
          <PlannerLink href="/expenses">{t("Open report")}</PlannerLink>
        </div>
        <div className="cost-overview-grid">
          <div className="cost-total">
            <strong>{formatMoney(report.total)}</strong>
            <span>{t("Known costs, including the venues")}</span>
            <BudgetLine total={report.total} />
            <small>
              {report.venues.length
                ? t("Includes {venues}.", { venues: report.venues.map(({ venue }) => venue.name).join(", ") })
                : t("No venues yet; venue costs are excluded.")}
            </small>
          </div>
          <div className="cost-list">
            {report.categories.map((category, index) => (
              <div className="cost-row" key={category.name}>
                <div className="cost-label">
                  <span>
                    <NavIcon name={CATEGORY_ICON[category.name]} />
                    {t(category.name)}
                  </span>
                  <strong>{formatMoney(category.amount)}</strong>
                </div>
                <CostShare percent={(category.amount / maxCost) * 100} kind={index} />
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="quick-links">
        <span>{t("Plan")}</span>
        <PlannerLink href="/venues">
          <NavIcon name="venues" />
          {t("Venues")}
        </PlannerLink>
        <PlannerLink href="/attires">
          <NavIcon name="attire" />
          {t("Attire")}
        </PlannerLink>
        <PlannerLink href="/decorations">
          <NavIcon name="decor" />
          {t("Decor")}
        </PlannerLink>
        <PlannerLink href="/entertainments">
          <NavIcon name="entertainment" />
          {t("Entertainment")}
        </PlannerLink>
        <PlannerLink href="/photo-videos">
          <NavIcon name="photo" />
          {t("Photo + video")}
        </PlannerLink>
        <PlannerLink href="/other-expenses">
          <NavIcon name="other" />
          {t("Other expenses")}
        </PlannerLink>
      </div>
    </>
  );
}

const PLACE_LABEL: Record<Place, string> = { city_hall: "City Hall", church: "Church", restaurant: "Restaurant" };

/** The number, with "4 adults · 2 children" under it when children come too. */
function PeopleCell({ people, label }: { people: PeopleCount; label: string }) {
  return (
    <td data-label={label}>
      <strong>{people.total}</strong>
      {people.children > 0 && <small className="cell-muted">{describePeople(people)}</small>}
    </td>
  );
}

/** How many people come to each place: guests and the children they bring. */
function PlacesPanel({ guests }: { guests: Guest[] }) {
  const counts = placeHeadcounts(guests);
  return (
    <section className="insight-panel places-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">{t("HEAD COUNT")}</p>
          <PanelTitle icon="pin">{t("Who comes where")}</PanelTitle>
        </div>
        <PlannerLink href="/event">{t("The event")}</PlannerLink>
      </div>
      <div className="table-scroll">
        <table className="places-table">
          <thead>
            <tr>
              <th scope="col">{t("Place")}</th>
              <th scope="col">{t("Coming")}</th>
              <th scope="col">{t("Awaiting reply")}</th>
              <th scope="col">{t("Not coming")}</th>
              <th scope="col">{t("Invited")}</th>
            </tr>
          </thead>
          <tbody>
            {counts.map((count) => (
              <tr key={count.place}>
                <th scope="row">
                  <PlaceIcon kind={count.place} bare />
                  {t(PLACE_LABEL[count.place])}
                </th>
                <PeopleCell people={count.coming} label={t("Coming")} />
                <PeopleCell people={count.awaiting} label={t("Awaiting reply")} />
                <PeopleCell people={count.notComing} label={t("Not coming")} />
                <PeopleCell people={count.invited} label={t("Invited")} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="panel-note">
        {t(
          "A plus-one and children come with their guest to every place the guest said yes to. Menus are only for the restaurant.",
        )}
      </p>
    </section>
  );
}

const STATUS_LABEL = { yes: "Coming", ceremony: "Ceremony only", pending: "Awaiting reply", no: "Not coming" } as const;

/** Children and their parents: counts, menus and one row per family, with the report downloads. */
function ChildrenPanel({ guests, tables }: { guests: Guest[]; tables: SeatingTable[] }) {
  const report = buildChildrenReport(guests);
  const hasChildren = report.families.length > 0;
  const tableLabel = (id: number | null) => {
    if (id == null) return t("No table");
    return tableTitleById(tables, id);
  };
  return (
    <section className="insight-panel children-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">{t("CHILDREN")}</p>
          <PanelTitle icon="child">{t("Children and parents")}</PanelTitle>
        </div>
        <div className="panel-actions">
          <DownloadCsvLink href="/api/v1/export/children" hasData={hasChildren} />
          <ExportChildrenPdfButton guests={guests} tables={tables} hasData={hasChildren} />
        </div>
      </div>
      <div className="children-stats">
        <div>
          <span>{t("Children coming")}</span>
          <strong>{report.coming}</strong>
          {report.ceremonyOnly > 0 && (
            <small className="cell-muted">{t("{n} at a ceremony only", { n: report.ceremonyOnly })}</small>
          )}
        </div>
        <div>
          <span>{t("Awaiting reply")}</span>
          <strong>{report.awaiting}</strong>
        </div>
        <div>
          <span>{t("Not coming")}</span>
          <strong>{report.notComing}</strong>
        </div>
        <div>
          <span>{t("Families with children")}</span>
          <strong>{report.families.length}</strong>
        </div>
      </div>
      <p className="menu-counts-label">{t("Menus for the children coming")}</p>
      <div className="mix-list">
        <div className="mix-row">
          <span>
            <MenuIcon kind="standard" />
            {t("Children's standard menu")}
          </span>
          <strong>{report.menus.child}</strong>
        </div>
        <div className="mix-row">
          <span>
            <MenuIcon kind="vegetarian" />
            {t("Children's vegetarian menu")}
          </span>
          <strong>{report.menus.vegetarian}</strong>
        </div>
      </div>
      <p className="menu-counts-label">{t("Children per invitation")}</p>
      {report.families.length ? (
        <div className="mix-list">
          {report.families.map((family) => (
            <div className="mix-row" key={family.key}>
              <span>
                {parentNames(family)}
                <small className={`cell-muted${family.status === "yes" ? "" : " is-pending"}`}>
                  {" "}
                  · {t(STATUS_LABEL[family.status])}
                </small>
                <small className="cell-muted"> · {tableLabel(family.tableId)}</small>
                <small className="cell-muted">
                  {" "}
                  ·{" "}
                  {describeChildMenus({
                    ...family.parents[0],
                    children_count: family.children,
                    children_menus: family.menus,
                  })}
                </small>
              </span>
              <strong>{family.children}</strong>
            </div>
          ))}
        </div>
      ) : (
        <p className="panel-empty">{t("No guest is bringing children.")}</p>
      )}
    </section>
  );
}

/** Downloads the children report as a PDF. */
function ExportChildrenPdfButton({
  guests,
  tables,
  hasData,
}: {
  guests: Guest[];
  tables: SeatingTable[];
  hasData: boolean;
}) {
  const showToast = useToast();
  const [busy, setBusy] = useState(false);
  const exportPdf = async () => {
    setBusy(true);
    try {
      // Loaded on demand: the PDF library is only needed for this button.
      const [{ downloadChildrenPdf }, event] = await Promise.all([
        import("@/lib/client/children-pdf"),
        api<EventDetails>("/api/v1/event").catch(() => null),
      ]);
      await downloadChildrenPdf({ guests, tables, eventLine: eventLine(event), generatedOn: todayIso() });
    } catch (error) {
      console.error("PDF export failed:", error);
      showToast(t("Could not create the PDF. Please try again."), true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <button
      className="button button-primary"
      type="button"
      disabled={!hasData || busy}
      title={nothingToDownload(hasData)}
      aria-busy={busy}
      onClick={exportPdf}
    >
      <NavIcon name="download" />
      {t("Export PDF")}
    </button>
  );
}

/** For accounts from before there were emails; it goes away once theirs has one. */
function AddEmailNotice() {
  if (usePlanner().email !== null) return null;
  return (
    <p className="inline-notice add-email">
      {t(
        "Your account has no email yet. Add it, or link your Google account, so you don't end up with a second account.",
      )}{" "}
      <PlannerLink href="/settings">{t("Open Settings")}</PlannerLink>
    </p>
  );
}

export function Dashboard() {
  const { data, error } = usePlannerData();
  const { exchangeRate } = usePlanner();
  return (
    <section className="page-content insight-page" aria-labelledby="dashboard-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("THE WHOLE DAY, AT A GLANCE")}</p>
          <PageTitle id="dashboard-title">{t("Dashboard")}</PageTitle>
          <p className="page-description">{t("A quick read on your guest list, seating, and estimated costs.")}</p>
        </div>
        <PlannerLink className="button button-primary" href="/seating">
          <NavIcon name="seating" />
          {t("Tables & seating")}
        </PlannerLink>
      </div>
      <AddEmailNotice />
      <div className="insight-content">
        {error ? (
          <div className="report-error">{error}</div>
        ) : data && readyToPrice(data, exchangeRate) ? (
          <DashboardContent data={data} />
        ) : (
          <Loading variant="cards" rows={4} />
        )}
      </div>
    </section>
  );
}
