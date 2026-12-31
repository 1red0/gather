"use client";

import { useAttachments } from "@/features/attachments/hooks/useAttachments";
import { FilesBadge } from "@/features/attachments/ui/FilesBadge";
import { paidTableOf } from "@/features/records/model/resources";
import { daysUntil, dueLabel, formatDate } from "@/shared/client/format";
import { formatAmount } from "@/shared/client/money";
import { sortItems } from "@/shared/client/sort";
import type { Attachment } from "@/shared/domain/attachments";
import { t } from "@/shared/i18n";
import { PanelHeading } from "@/shared/ui/Panel";
import { useCanEdit, usePlanner } from "@/shared/ui/PlannerContext";
import { PlannerLink } from "@/shared/ui/PlannerLink";
import { useSort } from "@/shared/ui/Sortable";
import { SortableTable } from "@/shared/ui/SortableTable";

import { useLinkedLine } from "../hooks/useLinkedLine";
import type { Due } from "../model/dues";
import { confirmedText } from "../model/guests-counted";
import { lineAnchor, type PaymentLine } from "../model/payment-report";
import { Money } from "./Money";
import { PaidButton } from "./PaidButton";

const COLUMNS = ["item", "due_date", "cost", "paid", "remaining"] as const;
type Column = (typeof COLUMNS)[number];

/** What a column sorts by; a paid item has no due date to sort by. */
const sortValue = (line: PaymentLine, column: Column) =>
  column === "due_date" && line.status === "paid" ? null : line[column];

function ItemCell({ line, files }: { line: PaymentLine; files: Attachment[] }) {
  const table = paidTableOf(line.resource);
  return (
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
      {table && <FilesBadge files={files} table={table} id={line.id} />}
    </td>
  );
}

/** Each day something is due, with its amount. */
function Instalments({ dues }: { dues: Due[] }) {
  const { formatMoney } = usePlanner();
  return (
    <ul className="due-list">
      {dues.map(({ planned, date, amount, note }) => (
        <li key={planned ?? "rest"} className={date && daysUntil(date) < 0 ? "is-overdue" : undefined}>
          {date ? `${formatDate(date)} (${dueLabel(date)})` : t("No date")}
          {amount !== null && `: ${formatMoney(amount)}`}
          {note && ` · ${note}`}
        </li>
      ))}
    </ul>
  );
}

function DueDate({ date }: { date: string | null }) {
  if (!date) return <span className="cell-muted">{t("No date")}</span>;
  return (
    <>
      {formatDate(date)}
      <small className={daysUntil(date) < 0 ? "is-overdue" : undefined}>{dueLabel(date)}</small>
    </>
  );
}

function DueCell({ line }: { line: PaymentLine }) {
  if (line.status === "paid") return <span className="pay-badge is-paid">{t("Paid")}</span>;
  const hasPlan = line.dues.some(({ planned }) => planned !== null);
  return (
    <span className="due-cell">
      {line.status === "partial" && <span className="pay-badge is-partial">{t("Partly paid")}</span>}
      {hasPlan ? <Instalments dues={line.dues} /> : <DueDate date={line.due_date} />}
    </span>
  );
}

/** What is left, and in the item's own currency when the rates of the payments' days make the subtraction differ. */
function LeftCell({ line: { remaining, own_left: own, rates } }: { line: PaymentLine }) {
  const { formatMoney } = usePlanner();
  if (remaining == null) return "—";
  const amount = own && formatAmount(own.amount, own.currency);
  return (
    <span>
      {formatMoney(remaining)}
      {amount && (
        <small className="amount-note">{rates.length ? amount : t("{amount} at today's rate", { amount })}</small>
      )}
    </span>
  );
}

/** The cost and, while more guests may still say yes, for how many it is. */
function CostWithGuests({ line: { cost, confirmed_so_far: count } }: { line: PaymentLine }) {
  if (count === null) return <Money amount={cost} />;
  return (
    <span>
      <Money amount={cost} />
      <small className="amount-note">{confirmedText(count)}</small>
    </span>
  );
}

/** What is left, with a button for paying what is due first. */
function LeftToPay({ line, onPaid }: { line: PaymentLine; onPaid: () => void }) {
  const [due] = line.dues;
  return (
    <div className="left-cell">
      <LeftCell line={line} />
      {due && <PaidButton toPay={{ line, due }} onSaved={onPaid} />}
    </div>
  );
}

interface PaymentRowProps {
  line: PaymentLine;
  files: Attachment[];
  /** Whether a reminder led here. */
  isLinked: boolean;
  onPaid: () => void;
}

function PaymentRow({ line, files, isLinked, onPaid }: PaymentRowProps) {
  const { formatMoney } = usePlanner();
  const classes = [line.status === "paid" && "is-done", isLinked && "is-linked"].filter(Boolean).join(" ");
  return (
    <tr id={lineAnchor(line)} className={classes || undefined}>
      <ItemCell line={line} files={files} />
      <td data-label={t("Next due")}>
        <DueCell line={line} />
      </td>
      <td data-label={t("Cost")} className="amount-cell">
        <CostWithGuests line={line} />
      </td>
      <td data-label={t("Paid")} className="amount-cell">
        <span>
          {formatMoney(line.paid)}
          {line.above > 0 && (
            <small className="amount-note">{t("{amount} above the cost", { amount: formatMoney(line.above) })}</small>
          )}
        </span>
      </td>
      <td data-label={t("Remaining")} className="amount-cell">
        <LeftToPay line={line} onPaid={onPaid} />
      </td>
    </tr>
  );
}

/** Every vendor and item with what it costs, what is paid and what is still owed. */
export function PaymentsTable({ lines, onPaid }: { lines: PaymentLine[]; onPaid: () => void }) {
  const linked = useLinkedLine();
  const canEdit = useCanEdit();
  const { files } = useAttachments();
  const sorting = useSort();
  const labels: Record<Column, string> = {
    item: t("Item"),
    due_date: t("Next due"),
    cost: t("Cost"),
    paid: t("Paid"),
    remaining: t("Remaining"),
  };
  return (
    <section className="insight-panel expense-lines">
      <PanelHeading
        eyebrow={t("WHAT IS OWED")}
        icon="wallet"
        title={t("Payments")}
        aside={canEdit && <span>{t("Add payments, instalments and due dates when editing a vendor.")}</span>}
      />
      <SortableTable
        className="payments-table"
        columns={COLUMNS.map((column) => [column, labels[column]] as const)}
        sorting={sorting}
        empty={t("No vendors or items yet.")}
      >
        {sortItems(lines, sorting.sort, (line, column) => sortValue(line, column as Column)).map((line) => (
          <PaymentRow
            key={lineAnchor(line)}
            line={line}
            files={files}
            isLinked={linked === lineAnchor(line)}
            onPaid={onPaid}
          />
        ))}
      </SortableTable>
    </section>
  );
}
