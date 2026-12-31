import { isLate, type CalendarItem } from "@/features/calendar/model/calendar";
import { requiresConfirmedRsvp } from "@/shared/domain/enums";
import type { Guest, PlannerData } from "@/shared/domain/records";
import { tn } from "@/shared/i18n";

/** Something still ahead: a to-do, an unpaid bill or one of the wedding's own dates. A to-do may have no date yet. */
export type UpcomingItem = Omit<CalendarItem, "date"> & { date: string | null };

/** What is ahead, soonest first, apart from what should have been done already. */
export interface Upcoming {
  late: UpcomingItem[];
  next: UpcomingItem[];
}

/** How many haven't answered yet; the couple and the godparents aren't asked. */
export const notAnswered = (guests: Guest[]): number =>
  guests.filter(({ guest_type, rsvp_status }) => rsvp_status === "pending" && !requiresConfirmedRsvp(guest_type))
    .length;

/** The last day for answers matters while somebody still has to give one. */
function withWaiting(item: UpcomingItem, waiting: number): UpcomingItem[] {
  if (item.moment !== "deadline") return [item];
  if (!waiting) return [];
  return [{ ...item, detail: tn(waiting, "{n} guest hasn't answered", "{n} guests haven't answered") }];
}

/** What is ahead among everything with a date, then the open to-dos without one. */
export function upcomingItems(
  items: CalendarItem[],
  { tasks, guests }: Pick<PlannerData, "tasks" | "guests">,
  today: string,
): Upcoming {
  const ahead = items.filter((item) => item.date >= today && item.kind !== "paid" && !item.done);
  const undated = tasks
    .filter((task) => !task.done && task.due_date === null)
    .map((task): UpcomingItem => ({
      key: `task-${task.id}`,
      kind: "task",
      date: null,
      title: task.title,
      detail: task.assignee,
      record: { resource: "tasks", id: task.id },
    }));
  const waiting = notAnswered(guests);
  return {
    late: items.filter((item) => isLate(item, today)),
    next: [...ahead.flatMap((item) => withWaiting(item, waiting)), ...undated],
  };
}
