/** The to-do list: its parts, their order and headings, and rows that stay where they were changed. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { chosenRecords, EVERYTHING, withStaying } from "@/features/records/model/list-view";
import { resource } from "@/features/records/model/resources";
import { monthHeadings, taskParts } from "@/features/records/model/task-list";
import { setCurrentLang } from "@/shared/i18n";

import { aGuest, aTask } from "../support/records";

const tasks = [
  aTask({ id: 1, done: true, due_date: "2027-01-01" }),
  aTask({ id: 2, due_date: null }),
  aTask({ id: 3, due_date: "2027-03-20" }),
  aTask({ id: 4, due_date: "2027-02-10" }),
  aTask({ id: 5, due_date: "2027-03-02" }),
];
const chosen = (category: string, sort = EVERYTHING.sort) =>
  chosenRecords(tasks, resource("tasks"), { ...EVERYTHING, category, sort });
const ids = (list: Array<{ id: number }>) => list.map(({ id }) => id);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2027-02-15T12:00:00") });
  setCurrentLang("en");
});
afterEach(() => void vi.useRealTimers());

describe("the to-do list", () => {
  it("has the finished tasks apart, however it is sorted", () => {
    expect(ids(chosen(""))).toEqual([4, 5, 3, 2]);
    expect(ids(chosen("", { field: "due_date", dir: "desc" }))).toEqual([3, 5, 4, 2]);
    expect(ids(chosen("late"))).toEqual([4]);
    expect(ids(chosen("done"))).toEqual([1]);
    expect(taskParts(tasks).map(({ count }) => count)).toEqual([4, 1, 1]);
  });

  it("has only the tasks of whoever was chosen", () => {
    const shared = [aTask({ id: 1, assignee: "Ana, Dan" }), aTask({ id: 2, assignee: "Dan" }), aTask({ id: 3 })];
    const of = (assignee: string) =>
      ids(chosenRecords(shared, resource("tasks"), { ...EVERYTHING, filters: { assignee } }));
    expect(of("is:ana")).toEqual([1]);
    expect(of("nobody")).toEqual([3]);
  });

  it("goes by the hour within a day", () => {
    const due_date = "2027-03-20";
    const day = [
      aTask({ id: 1, due_date }),
      aTask({ id: 2, due_date, due_time: "17:00" }),
      aTask({ id: 3, due_date, due_time: "09:30" }),
    ];
    expect(ids(chosenRecords(day, resource("tasks"), EVERYTHING))).toEqual([3, 2, 1]);
  });

  it("has a heading for what is late, each month and what has no day", () => {
    expect([...monthHeadings(chosen(""), EVERYTHING)]).toEqual([
      [4, "Late"],
      [5, "March 2027"],
      [2, "No due date"],
    ]);
    const byTitle = { ...EVERYTHING, sort: { field: "title", dir: "asc" as const } };
    expect(monthHeadings(chosen(""), byTitle).size).toBe(0);
    expect(monthHeadings(chosen("done"), { ...EVERYTHING, category: "done" }).size).toBe(0);
  });
});

describe("a row changed under a filter", () => {
  const choose = (list: Parameters<typeof chosenRecords>[0]) =>
    chosenRecords(list, resource("guests"), { ...EVERYTHING, filters: { rsvp_status: "pending" } });
  const before = [aGuest({ id: 1, name: "Ana" }), aGuest({ id: 2, name: "Dan" }), aGuest({ id: 3, name: "Eva" })];
  const after = before.map((guest) => (guest.id === 2 ? { ...guest, rsvp_status: "yes" } : guest));

  it("stays in its place, as it is now, and is told apart", () => {
    const was = new Map(before.filter(({ id }) => id === 2).map((guest) => [guest.id, guest] as const));
    const { found, staying } = withStaying(after, was, choose);
    expect(ids(found)).toEqual([1, 2, 3]);
    expect(found[1]?.rsvp_status).toBe("yes");
    expect([...staying]).toEqual([2]);
  });

  it("is gone when nothing holds it, or when it was deleted", () => {
    expect(ids(withStaying(after, new Map(), choose).found)).toEqual([1, 3]);
    const was = new Map([[2, before[1]!]]);
    expect(
      ids(
        withStaying(
          after.filter(({ id }) => id !== 2),
          was,
          choose,
        ).found,
      ),
    ).toEqual([1, 3]);
  });
});
