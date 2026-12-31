"use client";

import { FilesBadge } from "@/features/attachments/ui/FilesBadge";
import { paidTableOf } from "@/features/records/model/resources";
import { daysUntil, dueLabel, formatDate } from "@/shared/client/format";
import { formatAmount } from "@/shared/client/money";
import type { Attachment } from "@/shared/domain/attachments";
import { t } from "@/shared/i18n";
import { usePlanner } from "@/shared/ui/PlannerContext";

import type { Due } from "../model/dues";
import { confirmedText } from "../model/guests-counted";
import { lineAnchor, type PaymentLine } from "../model/payment-report";
import { Money } from "./Money";
import { PaidButton } from "./PaidButton";

interface PaymentLineRowProps {
  line: PaymentLine;
  files: Attachment[];
  /** Whether a reminder led here. */
  isLinked: boolean;
  onPaid: () => void;
  /** Opens its payments. */
  onOpen: () => void;
}

function ItemCell({ line, files, onOpen }: Pick<PaymentLineRowProps, "line" | "files" | "onOpen">) {
  const table = paidTableOf(line.resource);
  return (
    <td data-label={t("Item")}>
      <button className="item-link" type="button" onClick={onOpen}>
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
      </button>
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
  if (remaining == null) return <span>—</span>;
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

/** A payment: on phones two lines, with its name, what is left, the date and the button for paying. */
export function PaymentLineRow({ line, files, isLinked, onPaid, onOpen }: PaymentLineRowProps) {
  const { formatMoney } = usePlanner();
  const classes = [line.status === "paid" && "is-done", isLinked && "is-linked"].filter(Boolean).join(" ");
  return (
    <tr id={lineAnchor(line)} className={classes || undefined}>
      <ItemCell line={line} files={files} onOpen={onOpen} />
      <td data-label={t("Next due")} className="due-to-pay">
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
      <td data-label={t("Remaining")} className="amount-cell left-to-pay">
        <LeftToPay line={line} onPaid={onPaid} />
      </td>
    </tr>
  );
}
