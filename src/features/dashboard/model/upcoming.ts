import { confirmedText } from "@/features/expenses/model/guests-counted";
import type { PaymentLine } from "@/features/expenses/model/payment-report";
import type { PlannerData } from "@/shared/domain/records";

/** Something still to do: an open task or an unpaid bill. */
export interface UpcomingItem {
  key: string;
  kind: "task" | "payment";
  title: string;
  /** For how many guests the amount is, while more may still say yes. */
  note?: string | undefined;
  due: string | null;
  href: string;
}

const SHOWN = 6;

/** Open tasks and unpaid bills, soonest first and those without a date last. */
export function upcomingItems(
  tasks: PlannerData["tasks"],
  payments: PaymentLine[],
  formatMoney: (value: number) => string,
): UpcomingItem[] {
  const open = tasks
    .filter((task) => !task.done)
    .map((task): UpcomingItem => ({
      key: `task-${task.id}`,
      kind: "task",
      title: task.title,
      due: task.due_date,
      href: "/tasks",
    }));
  const unpaid = payments
    .filter((line) => line.due_date && line.status !== "paid")
    .map((line): UpcomingItem => ({
      key: `pay-${line.resource}-${line.id}`,
      kind: "payment",
      title: line.remaining ? `${line.item} · ${formatMoney(line.remaining)}` : line.item,
      note: line.confirmed_so_far === null ? undefined : confirmedText(line.confirmed_so_far),
      due: line.due_date,
      href: "/expenses",
    }));
  return [...open, ...unpaid]
    .sort((left, right) => (left.due ?? "9999").localeCompare(right.due ?? "9999"))
    .slice(0, SHOWN);
}
