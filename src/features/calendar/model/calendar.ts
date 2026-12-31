import type { CeremonyMoment, WeddingDates } from "@/shared/client/event-details";
import type { PaidRecord, PlannerData, Task } from "@/shared/domain/records";
import { addDays, answerChangeDeadline, dateParts } from "@/shared/domain/dates";
import type { Currency } from "@/shared/domain/currency";
import { t } from "@/shared/i18n";

import { confirmedText } from "@/features/expenses/model/guests-counted";
import type { Due } from "@/features/expenses/model/dues";
import { plannedMoved, type ToPay } from "@/features/expenses/model/record-paid";
import type { PaymentLine, PaymentReport } from "@/features/expenses/model/payment-report";
import { recordInRon } from "@/features/expenses/model/item-money";

/** What the calendar shows, each of which can be hidden. */
export const CALENDAR_KINDS = ["event", "task", "due", "paid"] as const;
export type CalendarKind = (typeof CALENDAR_KINDS)[number];

/** The kinds there are for someone: without the payments when they don't see the budget. */
export const kindsFor = (seesBudget: boolean): CalendarKind[] =>
  CALENDAR_KINDS.filter((kind) => seesBudget || (kind !== "due" && kind !== "paid"));

export interface CalendarItem {
  key: string;
  kind: CalendarKind;
  /** YYYY-MM-DD */
  date: string;
  title: string;
  /** The hour and place, or the amount. */
  detail: string | null;
  /** For the wedding's own dates: which one it is. */
  moment?: "restaurant" | "church" | "city_hall" | "deadline";
  /** The task, or what is paid for. */
  record?: { resource: keyof PlannerData; id: number };
  /** The planned instalments a payment due is one of, and its place among them. */
  plan?: { of: PaidRecord; at: number };
  /** What a payment due is for, to write it down as paid. */
  toPay?: ToPay;
  /** A task's hour, which orders those of one day. */
  time?: string | null;
  /** A task that is done. */
  done?: boolean;
}

function weddingItems(event: WeddingDates): CalendarItem[] {
  const items: CalendarItem[] = [];
  const add = (
    moment: "restaurant" | "church" | "city_hall",
    title: string,
    { date, time, location_name }: CeremonyMoment,
  ) => {
    if (!date) return;
    const detail = [time && t("at {time}", { time }), location_name].filter(Boolean).join(" · ") || null;
    items.push({ key: `event-${moment}`, kind: "event", date, title, detail, moment });
  };
  // A ceremony without a date of its own is on the wedding day, once anything about it is known.
  const ceremony = (one: CeremonyMoment): CeremonyMoment => ({
    ...one,
    date: one.date ?? (one.time || one.location_name ? event.event_date : null),
  });
  add("city_hall", t("Civil ceremony"), ceremony(event.city_hall));
  add("church", t("Religious ceremony"), ceremony(event.church));
  add("restaurant", t("Wedding party at the restaurant"), {
    date: event.event_date,
    time: event.event_time,
    location_name: event.location_name,
  });
  const deadline = answerChangeDeadline(event.event_date);
  if (deadline)
    items.push({
      key: "event-deadline",
      kind: "event",
      date: deadline,
      title: t("Last day for RSVP answers"),
      detail: null,
      moment: "deadline",
    });
  return items;
}

/** How amounts are shown: the switch's currency, today's rate and the formatter for RON amounts. */
export interface Money {
  currency: Currency;
  rate: number;
  format: (ron: number) => string;
}

/** What is left to pay and, while more guests may still say yes, for how many it is. */
function dueDetail({ confirmed_so_far: count }: PaymentLine, due: Due, format: Money["format"]): string | null {
  if (!due.amount) return null;
  if (due.planned !== null) return [format(due.amount), due.note].filter(Boolean).join(" · ");
  return count === null ? format(due.amount) : `${format(due.amount)}, ${confirmedText(count)}`;
}

/** Each day something is due for it: the planned instalments and the rest. */
const dueItems = (line: PaymentLine, source: PaidRecord | undefined, format: Money["format"]): CalendarItem[] =>
  line.dues.flatMap((due): CalendarItem[] => {
    if (!due.date || line.status === "paid") return [];
    return [
      {
        key: `due-${line.resource}-${line.id}${due.planned === null ? "" : `-${due.planned}`}`,
        kind: "due",
        date: due.date,
        title: line.item,
        detail: dueDetail(line, due, format),
        record: { resource: line.resource, id: line.id },
        toPay: { line, due },
        ...(source && due.planned !== null && { plan: { of: source, at: due.planned } }),
      },
    ];
  });

function paymentItems(data: PlannerData, report: PaymentReport, { currency, rate, format }: Money): CalendarItem[] {
  return report.lines.flatMap((line) => {
    const { resource } = line;
    const record = { resource, id: line.id };
    const key = `${resource}-${line.id}`;
    const source = (data[resource] as PaidRecord[]).find(({ id }) => id === line.id);
    const items = dueItems(line, source, format);
    if (!source) return items;
    for (const payment of source.payments) {
      // Worked out like the budget's "paid", so the two never differ.
      const { paid_shown } = recordInRon({ ...source, payments: [payment] }, rate, currency);
      items.push({
        key: `paid-${key}-${payment.id}`,
        kind: "paid",
        date: payment.paid_on,
        title: line.item,
        detail: format(paid_shown),
        record,
      });
    }
    return items;
  });
}

/** A task's hour and who does it. */
export const taskDetail = ({ due_time, assignee }: Pick<Task, "due_time" | "assignee">): string | null =>
  [due_time && t("at {time}", { time: due_time }), assignee].filter(Boolean).join(" · ") || null;

/** After any hour: a task without one. */
const NO_HOUR = "99";

/** Everything with a date, by day; on one day the wedding first, then to-dos, then payments. */
export function calendarItems(
  data: PlannerData,
  report: PaymentReport,
  event: WeddingDates,
  money: Money,
): CalendarItem[] {
  const tasks = data.tasks
    .flatMap((task) => (task.due_date === null ? [] : [{ ...task, due_date: task.due_date }]))
    .map((task): CalendarItem => ({
      key: `task-${task.id}`,
      kind: "task",
      date: task.due_date,
      title: task.title,
      detail: taskDetail(task),
      record: { resource: "tasks", id: task.id },
      done: task.done,
      time: task.due_time,
    }));
  // Sorting keeps the order of items on the same day.
  return [...weddingItems(event), ...tasks, ...paymentItems(data, report, money)].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      CALENDAR_KINDS.indexOf(a.kind) - CALENDAR_KINDS.indexOf(b.kind) ||
      (a.time ?? NO_HOUR).localeCompare(b.time ?? NO_HOUR),
  );
}

/** Still to be done or paid, and its day has passed. */
export const isLate = (item: CalendarItem, today: string): boolean =>
  item.date < today && (item.kind === "due" || (item.kind === "task" && !item.done));

/** An item's colour and state, as classes. */
export const itemClass = (item: CalendarItem, today: string): string =>
  `is-${item.moment ?? item.kind}${item.done ? " is-done" : ""}${isLate(item, today) ? " is-late" : ""}`;

/** What moving to another day changes: a due date. The rest is moved where it is kept. */
export const canMove = (item: CalendarItem): boolean => item.kind === "task" || item.kind === "due";

/** What to save in its record to move it to another day. */
export const movedTo = ({ plan }: CalendarItem, day: string) =>
  plan ? { planned_payments: plannedMoved(plan.of, plan.at, day) } : { due_date: day };

const iso = (time: number) => new Date(time).toISOString().slice(0, 10);

/** "2027-01" for any of its days. */
export const monthOf = (day: string): string => day.slice(0, 7);

export function addMonths(month: string, months: number): string {
  const [year, number] = dateParts(month);
  return monthOf(iso(Date.UTC(year, number - 1 + months, 1)));
}

/** The same day of another month, or its last one when it is shorter. */
export function sameDayIn(month: string, day: string): string {
  const last = addDays(`${addMonths(month, 1)}-01`, -1);
  const same = `${month}-${day.slice(8)}`;
  return same < last ? same : last;
}

/** The whole weeks, Monday first, that a month touches. */
export function weeksOf(month: string): string[][] {
  const first = `${month}-01`;
  const [year, number] = dateParts(month);
  const sinceMonday = (new Date(Date.UTC(year, number - 1, 1)).getUTCDay() + 6) % 7;
  const weeks: string[][] = [];
  for (let monday = addDays(first, -sinceMonday); monday < `${addMonths(month, 1)}-01`; monday = addDays(monday, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, day) => addDays(monday, day)));
  }
  return weeks;
}

/** The items of each day, for days that have any. */
export function byDay(items: CalendarItem[]): Map<string, CalendarItem[]> {
  const days = new Map<string, CalendarItem[]>();
  for (const item of items) days.set(item.date, [...(days.get(item.date) ?? []), item]);
  return days;
}

/** For an empty month: the first day after it with something on it, or else the last one before. */
export function nearestDay(items: CalendarItem[], month: string): string | null {
  return (
    items.find((item) => monthOf(item.date) > month)?.date ??
    items.findLast((item) => monthOf(item.date) < month)?.date ??
    null
  );
}
