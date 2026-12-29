"use client";

import type { PlannerData } from "@/shared/domain/records";

import { dataInRon, readyToPrice } from "../model/item-money";
import { buildExpenseReport, buildGiftSummary, buildPaymentReport } from "../model/expenses";
import { hasBudget } from "@/features/records/model/downloads";
import { choiceLabel } from "@/features/records/model/choices";
import { paidTableOf } from "@/features/records/model/resources";
import { type ResourceKey } from "@/features/records/model/resource-config";
import { describePeople } from "@/features/seating/model/seating";
import { sortItems } from "@/shared/client/sort";
import { daysUntil, dueLabel, formatDate, todayIso } from "@/shared/client/format";
import { compareVenues, type PickedVenues } from "../model/venue-choice";
import { compareWithBudget } from "../model/wedding-budget";
import { FALLBACK_RATE, type Currency } from "@/shared/domain/currency";
import type { WeddingBudget } from "@/shared/domain/schemas";
import { t, tn } from "@/shared/i18n";

import { PlaceIcon } from "@/shared/ui/PlaceIcon";
import { CATEGORY_ICON, NavIcon } from "@/shared/ui/Icons";
import { CostShare, NumberArt } from "@/shared/appearance/Look";
import { rateNote, usePlanner } from "@/shared/ui/PlannerContext";
import { PlannerLink } from "@/shared/ui/PlannerLink";
import { FilesBadge } from "@/features/attachments/ui/FilesBadge";
import { useAttachments } from "@/features/attachments/hooks/useAttachments";
import { usePlannerData } from "@/features/records/hooks/usePlannerData";
import { Loading } from "@/shared/ui/Loading";
import { PageTitle, PanelTitle } from "@/shared/ui/PageTitle";
import { PhoneSort, SortHeader, useSort } from "@/shared/ui/Sortable";
import { VenueComparisonPanel } from "./VenueComparison";
import { useWeddingBudget, WeddingBudgetPanel } from "./WeddingBudget";
import { PdfButton, pdfEventLine } from "@/shared/ui/PdfButton";

/** Downloads the budget as it is shown (venue, currency, language) as a PDF. */
function ExportPdfButton({ data, budget }: { data: PlannerData | null; budget: WeddingBudget | null }) {
  const { currency, exchangeRate, formatMoney } = usePlanner();
  const hasData = data && hasBudget(data, budget);

  async function make() {
    if (!data || !exchangeRate) return;
    // Loaded on demand: the PDF library is only needed for this button.
    const [{ downloadExpensesPdf }, line] = await Promise.all([import("../pdf/expenses-pdf"), pdfEventLine()]);
    const figuresIn = (shown: Currency) => {
      const priced = dataInRon(data, exchangeRate.rate, shown);
      const report = buildExpenseReport(priced, formatMoney);
      return {
        report,
        payments: buildPaymentReport(priced, report),
        gifts: buildGiftSummary(data, report),
        venues: compareVenues(priced),
        budget: budget && compareWithBudget(budget, report.total, exchangeRate.rate),
      };
    };
    await downloadExpensesPdf({
      ...figuresIn(currency),
      inOther: figuresIn(currency === "RON" ? "EUR" : "RON"),
      currency,
      ronPerEur: exchangeRate.rate,
      rateNote: rateNote(exchangeRate),
      eventLine: line,
      generatedOn: todayIso(),
    });
  }

  return (
    <div className="heading-actions no-print">
      <PdfButton hasData={hasData} ready={exchangeRate !== null} make={make} />
    </div>
  );
}

function ExpensesContent({
  data,
  picked,
  onPicked,
  budget,
}: {
  data: PlannerData;
  picked: PickedVenues;
  onPicked: () => void;
  budget: ReturnType<typeof useWeddingBudget>;
}) {
  const { currency, formatMoney, exchangeRate } = usePlanner();
  const { files } = useAttachments();
  const priced = dataInRon(data, exchangeRate?.rate ?? FALLBACK_RATE.rate, currency);
  const report = buildExpenseReport(priced, formatMoney);
  const payments = buildPaymentReport(priced, report);
  const gifts = buildGiftSummary(data, report);
  const maxAmount = Math.max(1, ...report.categories.map((category) => category.amount));
  const pricedLines = report.rows.filter((row) => row.amount != null).length;
  const paymentSort = useSort();
  const detailSort = useSort();
  const paymentColumns = [
    ["item", t("Item")],
    ["due_date", t("Next due")],
    ["cost", t("Cost")],
    ["paid", t("Paid")],
    ["remaining", t("Remaining")],
  ] as const;
  const detailColumns = [
    ["category", t("Category")],
    ["item", t("Item")],
    ["basis", t("Calculation")],
    ["amount", t("Estimate")],
  ] as const;
  const paymentLines = sortItems(payments.lines, paymentSort.sort, (line, field) =>
    field === "item"
      ? line.item
      : field === "due_date"
        ? line.status === "paid"
          ? null
          : line.due_date
        : line[field as "cost" | "paid" | "remaining"],
  );
  const detailRows = sortItems(report.rows, detailSort.sort, (row, field) =>
    field === "category" ? `${t(row.category)} ${row.subcategory ?? ""}` : row[field as "item" | "basis" | "amount"],
  );

  return (
    <>
      <div className="expense-total-panel">
        <div className="expense-total-copy">
          <p className="eyebrow">{t("ESTIMATED TOTAL")}</p>
          <strong>{formatMoney(report.total)}</strong>
          <span>{t("Known costs only; unpriced items are excluded.")}</span>
        </div>
        <div className="venue-included">
          <span>{t("Venues in the total")}</span>
          {report.venues.length ? (
            <ul>
              {report.venues.map(({ venue, type, cost }) => (
                <li key={venue.id}>
                  <PlaceIcon kind={type} />
                  <span>
                    <small>{choiceLabel("venue_type", type)}</small>
                    {venue.name}
                  </span>
                  <strong>
                    {type !== "restaurant" && !venue.fees.length
                      ? t("No fees")
                      : cost == null
                        ? t("Not priced")
                        : formatMoney(cost)}
                  </strong>
                </li>
              ))}
            </ul>
          ) : (
            <p>{t("No venues yet.")}</p>
          )}
        </div>
      </div>

      <p className="calculation-note">
        {t(
          "One venue of each type is added: the restaurant charges menus and drinks for the {n} guests who replied yes ({people}); the church and City Hall add their fees.",
          {
            n: report.guestCount,
            people: describePeople({
              adults: report.confirmedCount,
              children: report.childrenCount,
              total: report.guestCount,
            }),
          },
        )}
        {report.childrenCount > 0 &&
          ` ${tn(report.childrenCount, "{n} child comes with them and is counted at the menu their parents chose (no drinks).", "{n} children come with them and are counted at the menus their parents chose (no drinks).")}`}
        {report.teamMenus.total > 0 &&
          ` ${tn(report.teamMenus.total, "The restaurant also serves {n} menu to the vendors' teams (entertainment, photo + video).", "The restaurant also serves {n} menus to the vendors' teams (entertainment, photo + video).")}`}
      </p>
      <p
        className={`exchange-rate-status${exchangeRate?.source === "Fallback" ? " is-fallback" : ""}`}
        aria-live="polite"
      >
        {exchangeRate && rateNote(exchangeRate)}
      </p>

      <WeddingBudgetPanel {...budget} total={report.total} />
      <VenueComparisonPanel
        comparisons={compareVenues(priced)}
        picked={picked}
        compare={(total) =>
          budget.budget && compareWithBudget(budget.budget, total, exchangeRate?.rate ?? FALLBACK_RATE.rate)
        }
        onPicked={onPicked}
      />

      <div className="metric-grid money-grid">
        <article className="metric-card metric-green">
          <span>
            <NavIcon name="check" />
            {t("Paid so far")}
          </span>
          <strong>{formatMoney(payments.totalPaid)}</strong>
          <small>{t("Deposits and payments entered on vendors")}</small>
          <NumberArt kind={0} />
        </article>
        <article className="metric-card metric-coral">
          <span>
            <NavIcon name="clock" />
            {t("Still to pay")}
          </span>
          <strong>{formatMoney(payments.totalRemaining)}</strong>
          <small>{t("Priced items only")}</small>
          <NumberArt kind={1} />
        </article>
        <article className="metric-card metric-gold">
          <span>
            <NavIcon name="favors" />
            {t("Gifts received")}
          </span>
          <strong>{formatMoney(gifts.total)}</strong>
          <small>{tn(gifts.givers, "{n} guest with a gift recorded", "{n} guests with a gift recorded")}</small>
          <NumberArt kind={2} />
        </article>
        <article className={`metric-card ${gifts.balance >= 0 ? "metric-green" : ""}`}>
          <span>
            <NavIcon name="balance" />
            {t("Gifts minus costs")}
          </span>
          <strong>{formatMoney(gifts.balance)}</strong>
          <small>
            {gifts.costPerGuest == null
              ? t("No confirmed guests yet")
              : t("{amount} per confirmed guest", { amount: formatMoney(gifts.costPerGuest) })}
          </small>
          <NumberArt kind={3} />
        </article>
      </div>

      <section className="insight-panel expense-lines">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">{t("WHAT IS OWED")}</p>
            <PanelTitle icon="wallet">{t("Payments")}</PanelTitle>
          </div>
          <span>{t("Add payments and the next due date when editing a vendor.")}</span>
        </div>
        <PhoneSort columns={paymentColumns} sort={paymentSort.sort} onChange={paymentSort.setSort} />
        <div className="table-scroll">
          <table className="records-table expense-table payments-table">
            <thead>
              <tr>
                {paymentColumns.map(([field, label]) => (
                  <SortHeader
                    key={field}
                    field={field}
                    label={label}
                    sort={paymentSort.sort}
                    onToggle={paymentSort.toggle}
                  />
                ))}
              </tr>
            </thead>
            <tbody>
              {paymentLines.length ? (
                paymentLines.map((line) => {
                  const settled = line.status === "paid";
                  const overdue = !settled && line.due_date != null && daysUntil(line.due_date) < 0;
                  return (
                    <tr key={`${line.resource}-${line.id}`} className={settled ? "is-done" : undefined}>
                      <td data-label={t("Item")}>
                        <PlannerLink className="item-link" href={`/${line.resource}`}>
                          <small>
                            {t(line.category)}
                            {line.subcategory && ` · ${line.subcategory}`}
                          </small>
                          {line.item}
                          {line.rates.map((rate) => (
                            <small key={rate} className="rate-value">
                              {rate}
                            </small>
                          ))}
                        </PlannerLink>
                        <FilesBadge files={files} table={paidTableOf(line.resource as ResourceKey)!} id={line.id} />
                      </td>
                      <td data-label={t("Next due")}>
                        {settled ? (
                          <span className="pay-badge is-paid">{t("Paid")}</span>
                        ) : (
                          <span className="due-cell">
                            {line.status === "partial" && (
                              <span className="pay-badge is-partial">{t("Partly paid")}</span>
                            )}
                            {line.due_date ? (
                              <>
                                {formatDate(line.due_date)}
                                <small className={overdue ? "is-overdue" : undefined}>{dueLabel(line.due_date)}</small>
                              </>
                            ) : (
                              <span className="cell-muted">{t("No date")}</span>
                            )}
                          </span>
                        )}
                      </td>
                      <td data-label={t("Cost")} className="amount-cell">
                        {line.cost == null ? (
                          <span className="cell-muted">{t("Not priced")}</span>
                        ) : (
                          formatMoney(line.cost)
                        )}
                      </td>
                      <td data-label={t("Paid")} className="amount-cell">
                        {formatMoney(line.paid)}
                      </td>
                      <td data-label={t("Remaining")} className="amount-cell">
                        {line.remaining == null ? "—" : formatMoney(line.remaining)}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5} className="empty-table-cell">
                    {t("No vendors or items yet.")}
                  </td>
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
              <PanelTitle icon="chart">{t("Cost breakdown")}</PanelTitle>
            </div>
          </div>
          <div className="expense-breakdown">
            {report.categories.map((category, index) => (
              <div className="expense-category" key={category.name}>
                <div className="cost-label">
                  <span>
                    <NavIcon name={CATEGORY_ICON[category.name]} />
                    {t(category.name)}
                  </span>
                  <strong>{formatMoney(category.amount)}</strong>
                </div>
                <CostShare percent={(category.amount / maxAmount) * 100} kind={index} />
              </div>
            ))}
          </div>
        </section>
        <section className="insight-panel expense-assumptions">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">{t("HOW IT IS CALCULATED")}</p>
              <PanelTitle icon="calculator">{t("Estimate basis")}</PanelTitle>
            </div>
          </div>
          <p>
            {t(
              "Prices are in each item's own currency, and those in EUR are added at today's rate, or at the rate of the day chosen for the item. Attire, entertainment, photo/video and other expenses use each record's listed price. Decor multiplies unit price by quantity; missing quantity is treated as one.",
            )}
          </p>
          <p>
            {t(
              "The restaurant's menu rates multiply the standard and vegetarian yes RSVP counts, and its drinks rate multiplies confirmed guests. Estimated average consumption is a planning guess; fixed open-bar pricing uses the contracted rate. Once the final drinks price is entered, it replaces the estimate. The church and City Hall add their fees.",
            )}
          </p>
          <p>
            {t(
              "Team menus entered on entertainment and photo + video vendors are added to the restaurant's bill, at its vendor team menu price or, when that is empty, its standard and vegetarian rates.",
            )}
          </p>
          <p>
            {t("Guests and tables have no direct expense fields. Their counts affect the restaurant estimate only.")}
          </p>
          <p>
            {t(
              "A payment counts at the BNR rate of the day it was made. Costs and what is left to pay are shown at today's rate, which is above, or at the rates chosen for the item.",
            )}
          </p>
        </section>
      </div>

      <section className="insight-panel expense-lines">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">{t("ITEMIZED")}</p>
            <PanelTitle icon="other">{t("Cost details")}</PanelTitle>
          </div>
          <span>{tn(pricedLines, "{n} priced line item", "{n} priced line items")}</span>
        </div>
        <PhoneSort columns={detailColumns} sort={detailSort.sort} onChange={detailSort.setSort} />
        <div className="table-scroll">
          <table className="records-table expense-table">
            <thead>
              <tr>
                {detailColumns.map(([field, label]) => (
                  <SortHeader
                    key={field}
                    field={field}
                    label={label}
                    sort={detailSort.sort}
                    onToggle={detailSort.toggle}
                  />
                ))}
              </tr>
            </thead>
            <tbody>
              {detailRows.length ? (
                detailRows.map((row, index) => (
                  <tr key={`${row.category}-${index}`}>
                    <td data-label={t("Category")}>
                      {t(row.category)}
                      {row.subcategory && <small className="cell-muted"> · {row.subcategory}</small>}
                    </td>
                    <td data-label={t("Item")}>{row.item}</td>
                    <td data-label={t("Calculation")}>{row.basis}</td>
                    <td data-label={t("Estimate")} className="amount-cell">
                      {row.amount == null ? (
                        <span className="cell-muted">{t("Not priced")}</span>
                      ) : (
                        formatMoney(row.amount)
                      )}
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
  const { data, picked, error, reload } = usePlannerData();
  const { exchangeRate } = usePlanner();
  const budget = useWeddingBudget();
  const ready =
    data && readyToPrice(data, exchangeRate) && budget.settled && (exchangeRate || budget.budget?.currency !== "EUR");
  return (
    <section className="page-content insight-page" aria-labelledby="expenses-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("COSTS, PAYMENTS AND GIFTS")}</p>
          <PageTitle id="expenses-title">{t("Budget")}</PageTitle>
          <p className="page-description">
            {t("Estimated costs from your vendors and guest menus, what is paid, and what is still owed.")}
          </p>
        </div>
        <ExportPdfButton data={budget.settled ? data : null} budget={budget.budget} />
      </div>
      <div className="insight-content">
        {ready && picked ? (
          <ExpensesContent data={data} picked={picked} onPicked={reload} budget={budget} />
        ) : (
          <Loading variant="cards" rows={4} error={error} onRetry={reload} />
        )}
      </div>
    </section>
  );
}
