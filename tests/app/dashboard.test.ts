import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CalendarItem } from "@/features/calendar/model/calendar";
import { guestTotals } from "@/features/dashboard/model/guest-totals";
import { newAnswers } from "@/features/dashboard/model/new-answers";
import { tableGroups } from "@/features/dashboard/model/table-groups";
import { upcomingItems } from "@/features/dashboard/model/upcoming";
import { countdown, coupleNames, whatNeedsYou } from "@/features/dashboard/model/wedding-day";
import type { Guest, PlannerData, SeatingTable } from "@/shared/domain/records";
import { itemAt } from "@/shared/item-at";
import { aGuest } from "../support/records";

type Task = PlannerData["tasks"][number];

const TODAY = "2027-05-01";
const task = (id: number, due_date: string | null, done = false) =>
  ({ id, title: `Task ${id}`, due_date, done }) as Task;
const dated = (key: string, date: string, more: Partial<CalendarItem> = {}): CalendarItem => ({
  key,
  kind: "due",
  date,
  title: key,
  detail: null,
  ...more,
});
const waiting = (id: number) => ({ id, guest_type: "friend", rsvp_status: "pending" }) as Guest;
const titles = (items: Array<{ title: string }>) => items.map(({ title }) => title);

describe("what is coming up", () => {
  const none = { tasks: [], guests: [] };

  it("keeps what is late apart, so that it doesn't push away what is next", () => {
    const late = Array.from({ length: 8 }, (_, index) => dated(`Late ${index}`, "2027-04-20"));
    const { late: overdue, next } = upcomingItems([...late, dated("Today", TODAY)], none, TODAY);
    expect(overdue).toHaveLength(8);
    expect(titles(next)).toEqual(["Today"]);
  });

  it("has the wedding on the day itself, and leaves out what is done, paid or over", () => {
    const items = [
      dated("City Hall", "2027-04-30", { kind: "event", moment: "city_hall" }),
      dated("Party", TODAY, { kind: "event", moment: "restaurant" }),
      dated("Paid", "2027-05-02", { kind: "paid" }),
      dated("Ticked", "2027-05-03", { kind: "task", done: true }),
    ];
    const { late, next } = upcomingItems(items, none, TODAY);
    expect([titles(late), titles(next)]).toEqual([[], ["Party"]]);
  });

  it("ends with the open to-dos that have no date", () => {
    const tasks = [task(1, null), task(2, null, true), task(3, "2027-05-02")];
    expect(titles(upcomingItems([dated("Bill", "2027-06-01")], { tasks, guests: [] }, TODAY).next)).toEqual([
      "Bill",
      "Task 1",
    ]);
  });

  it("says how many haven't answered by the last day, and drops it once all have", () => {
    const deadline = [dated("Last day", "2027-05-02", { kind: "event", moment: "deadline" })];
    const { next } = upcomingItems(deadline, { tasks: [], guests: [waiting(1), waiting(2)] }, TODAY);
    expect(itemAt(next, 0).detail).toBe("2 invitați fără răspuns");
    expect(upcomingItems(deadline, none, TODAY).next).toEqual([]);
  });
});

describe("the top of the dashboard", () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date(2027, 4, 1, 12) }));
  afterEach(() => vi.useRealTimers());

  it("counts the days to the wedding, and from it", () => {
    expect(["2027-10-12", "2027-05-02", TODAY, "2027-04-28"].map(countdown)).toEqual([
      "Peste 164 de zile",
      "Nunta e mâine",
      "Nunta e astăzi",
      "Acum 3 zile",
    ]);
  });

  it("names the couple once both are on the guest list, and until then the wedding", () => {
    const bride = { name: "Ana Pop", guest_type: "bride" } as Guest;
    const groom = { name: "Mihai Rus", guest_type: "groom" } as Guest;
    expect(coupleNames([groom, bride], "Nunta")).toBe("Ana Pop & Mihai Rus");
    expect(coupleNames([bride], "Nunta")).toBe("Nunta");
  });

  it("says one thing: answers about to close, then what is late, then what is next", () => {
    const deadline = dated("Ultima zi", "2027-05-02", { kind: "event", moment: "deadline", detail: "2 fără răspuns" });
    const bill = dated("Rochie", "2027-05-04");
    const late = [dated("Tort", "2027-04-20"), dated("Foto", "2027-04-21")];
    expect(whatNeedsYou({ late, next: [deadline, bill] })).toBe("Ultima zi: mâine. 2 fără răspuns.");
    expect(whatNeedsYou({ late, next: [bill] })).toBe("2 lucruri au termenul depășit.");
    expect(whatNeedsYou({ late: [], next: [bill] })).toBe("Urmează: Rochie, peste 3 zile.");
    expect(whatNeedsYou({ late: [], next: [] })).toBeNull();
  });
});

describe("the dashboard's guest totals", () => {
  const guest = (id: number, rsvp_status: Guest["rsvp_status"], table_id: number | null, children_count = 0) =>
    ({ id, rsvp_status, table_id, children_count }) as Guest;

  it("counts children with their parents, and who confirmed without a table that exists", () => {
    const guests = [guest(1, "yes", 1, 2), guest(2, "yes", null), guest(3, "yes", 9, 2), guest(4, "no", null, 1)];
    const totals = guestTotals(guests, [{ id: 1 }] as SeatingTable[]);
    expect(totals.coming).toMatchObject({ adults: 3, children: 4, total: 7 });
    expect(totals.notComing.total).toBe(2);
    expect(totals.notReplied.total).toBe(0);
    expect(totals.needsTable).toEqual({ adults: 2, children: 2, total: 4 });
  });
});

describe("how full the tables are", () => {
  const tables = (count: number) =>
    Array.from({ length: count }, (_, index) => ({
      id: index + 1,
      table_number: index + 1,
      capacity: 2,
    })) as SeatingTable[];
  const at = (table_id: number) => ({ table_id, children_count: 0 }) as Guest;
  const guests = [at(1), at(1), at(2)];

  it("draws every table while there are few", () => {
    const { drawn, full, empty } = tableGroups(tables(6), guests);
    expect(drawn.map(({ seated }) => seated)).toEqual([2, 1, 0, 0, 0, 0]);
    expect([full, empty]).toEqual([[], []]);
  });

  it("draws only the ones partly taken when there are many", () => {
    const { drawn, full, empty } = tableGroups(tables(7), guests);
    expect(drawn.map(({ table }) => table.id)).toEqual([2]);
    expect(full).toEqual([1]);
    expect(empty).toEqual([3, 4, 5, 6, 7]);
  });
});

describe("new answers", () => {
  const at = (day: string, time = "12:00") => new Date(`${day}T${time}`).getTime();
  const answered = (id: number, when: number, more: Partial<Guest> = {}) =>
    aGuest({ id, name: `G${id}`, rsvp_status: "yes", rsvp_by_link: true, rsvp_responded_at: when, ...more });

  it("are those sent on a link in the last week, newest first, a link's guests together", () => {
    const answers = newAnswers(
      [
        answered(1, at("2027-04-25", "00:00")),
        answered(2, at("2027-04-30"), { rsvp_message: "Venim cu drag" }),
        answered(3, at("2027-04-30"), { rsvp_status: "no" }),
        answered(4, at("2027-04-24", "23:59")),
        answered(5, at("2027-05-01"), { rsvp_by_link: false }),
        answered(6, at("2027-05-01"), { rsvp_status: "no", attends_church: true, church_answer: "yes" }),
      ],
      TODAY,
    );
    expect(answers.map(({ guests, message }) => [guests.map(({ guest, said }) => [guest.id, said]), message])).toEqual([
      [[[6, "ceremony"]], null],
      [
        [
          [2, "yes"],
          [3, "no"],
        ],
        "Venim cu drag",
      ],
      [[[1, "yes"]], null],
    ]);
  });
});
