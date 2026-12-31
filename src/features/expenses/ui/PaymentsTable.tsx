"use client";

import { useState } from "react";

import { useAttachments } from "@/features/attachments/hooks/useAttachments";
import type { PlannerData } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";
import { ListPages } from "@/shared/ui/ListPages";
import { PanelHeading } from "@/shared/ui/Panel";
import { useSort } from "@/shared/ui/Sortable";
import { SortableTable } from "@/shared/ui/SortableTable";

import { useLinkedLine } from "../hooks/useLinkedLine";
import { LINES_PER_PAGE, useShownLines } from "../hooks/useShownLines";
import { lineAnchor, type PaymentLine } from "../model/payment-report";
import { PaymentLineRow } from "./PaymentLineRow";
import { PaymentsForm } from "./PaymentsForm";

const COLUMNS = ["item", "due_date", "cost", "paid", "remaining"] as const;

/** Under the payments: the paid ones, when they are folded, and the other pages. */
function BelowPayments({ shown }: { shown: Omit<ReturnType<typeof useShownLines>, "frame"> }) {
  const { paid, page, total, hasPages, goToPage, toggleShowAll } = shown;
  return (
    <>
      {paid && (
        <button
          className="button button-secondary show-paid"
          type="button"
          aria-expanded={paid.shown}
          onClick={paid.toggle}
        >
          {paid.shown ? t("Hide what is paid") : tn(paid.count, "Show {n} paid item", "Show {n} paid items")}
        </button>
      )}
      {hasPages && (
        <ListPages list={page} total={total} size={LINES_PER_PAGE} onPick={goToPage} onToggleAll={toggleShowAll} />
      )}
    </>
  );
}

/** Every vendor and item with what it costs, what is paid and what is still owed. */
export function PaymentsTable({
  lines,
  data,
  onPaid,
}: {
  lines: PaymentLine[];
  data: PlannerData;
  onPaid: () => void;
}) {
  const linked = useLinkedLine();
  const { files } = useAttachments();
  const sorting = useSort();
  const { frame, ...shown } = useShownLines(lines, sorting.sort, linked);
  const [opened, setOpened] = useState<PaymentLine | null>(null);
  const record = opened && data[opened.resource].find(({ id }) => id === opened.id);
  const labels: Record<(typeof COLUMNS)[number], string> = {
    item: t("Item"),
    due_date: t("Next due"),
    cost: t("Cost"),
    paid: t("Paid"),
    remaining: t("Remaining"),
  };
  return (
    <section className="insight-panel expense-lines" ref={frame}>
      <PanelHeading
        eyebrow={t("WHAT IS OWED")}
        icon="wallet"
        title={t("Payments")}
        aside={<span>{t("Press an item to see its payments, instalments and due dates.")}</span>}
      />
      <SortableTable
        className="payments-table"
        columns={COLUMNS.map((column) => [column, labels[column]] as const)}
        sorting={sorting}
        empty={t("No vendors or items yet.")}
      >
        {shown.page.items.map((line) => (
          <PaymentLineRow
            key={lineAnchor(line)}
            line={line}
            files={files}
            isLinked={linked === lineAnchor(line)}
            onPaid={onPaid}
            onOpen={() => setOpened(line)}
          />
        ))}
      </SortableTable>
      <BelowPayments shown={shown} />
      {opened && record && (
        <PaymentsForm
          editing={{ key: opened.resource, record }}
          data={data}
          onClose={() => setOpened(null)}
          onSaved={onPaid}
        />
      )}
    </section>
  );
}
