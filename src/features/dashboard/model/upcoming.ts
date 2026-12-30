import type { Due } from "@/features/expenses/model/dues";
import { confirmedText } from "@/features/expenses/model/guests-counted";
import { lineAnchor, type PaymentLine } from "@/features/expenses/model/payment-report";
import type { ToPay } from "@/features/expenses/model/record-paid";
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
  /** What a payment is for, to write it down as paid. */
  toPay?: ToPay;
}

const SHOWN = 6;

/** An instalment's own note; for the rest, how many guests it is worked out for. */
function noteOf({ confirmed_so_far: count }: PaymentLine, { planned, note }: Due): string | undefined {
  if (planned !== null) return note ?? undefined;
  return count === null ? undefined : confirmedText(count);
}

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
    .filter((line) => line.status !== "paid")
    .flatMap((line) =>
      line.dues
        .filter((due) => due.date !== null)
        .map((due): UpcomingItem => ({
          key: `${lineAnchor(line)}-${due.planned ?? "rest"}`,
          kind: "payment",
          title: due.amount ? `${line.item} · ${formatMoney(due.amount)}` : line.item,
          note: noteOf(line, due),
          due: due.date,
          href: `/expenses#${lineAnchor(line)}`,
          toPay: { line, due },
        })),
    );
  return [...open, ...unpaid]
    .sort((left, right) => (left.due ?? "9999").localeCompare(right.due ?? "9999"))
    .slice(0, SHOWN);
}
