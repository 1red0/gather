/** How the to-do list is split: what is still open, what is late, what is done, and a heading for each month. */
import type { ApiRecord } from "@/shared/client/api";
import { daysUntil, formatMonth } from "@/shared/client/format";
import type { Task } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

import type { ListChoice } from "./list-view";

/** "" is what is still to do, late or not. */
export type TaskPart = "" | "late" | "done";

const LAST = "9999";

/** When a task is due, to sort by; an hour goes before a day without one. */
const dueAt = ({ due_date, due_time }: Task) => `${due_date ?? LAST} ${due_time ?? LAST}`;

/** Open tasks first, the soonest due first; tasks without a day after those with one. */
export const byUrgency = (a: Task, b: Task): number =>
  Number(a.done) - Number(b.done) || dueAt(a).localeCompare(dueAt(b)) || a.id - b.id;

const isLate = ({ done, due_date }: Task) => !done && due_date !== null && daysUntil(due_date) < 0;

/** Whether a task belongs to this part of the list. */
export function isInPart(task: Task, part: string): boolean {
  if (part === "late") return isLate(task);
  return task.done === (part === "done");
}

/** The parts to choose from, each with how many tasks it has. */
export const taskParts = (tasks: Task[]): Array<{ part: TaskPart; name: string; count: number }> =>
  (
    [
      ["", t("Still to do")],
      ["late", t("Late")],
      ["done", t("Finished")],
    ] as const
  ).map(([part, name]) => ({ part, name, count: tasks.filter((task) => isInPart(task, part)).length }));

function headingOf(task: Task): string {
  if (!task.due_date) return t("No due date");
  return daysUntil(task.due_date) < 0 ? t("Late") : formatMonth(task.due_date.slice(0, 7));
}

/** The headings of the open tasks, by the task that each stands above; none when they aren't in the order of their days, or have none. */
export function monthHeadings(records: ApiRecord[], { category, sort }: ListChoice): Map<number, string> {
  if (category !== "" || (sort && sort.field !== "due_date")) return new Map();
  const headings = (records as Task[]).map((task) => [task.id, headingOf(task)] as const);
  if (headings.every(([, heading]) => heading === t("No due date"))) return new Map();
  return new Map(headings.filter(([, heading], index) => heading !== headings[index - 1]?.[1]));
}
