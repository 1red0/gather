/** The ready-made list of tasks: its days, and adding it as one change. */
import { beforeEach, describe, expect, it } from "vitest";

import { hasUsualTasks, usualTasks } from "@/features/tasks/model/usual-tasks";
import type { WeddingDates } from "@/shared/client/event-details";
import { setCurrentLang } from "@/shared/i18n";

import { signIn } from "../support/accounts";
import { at, call, ok } from "../support/api";

const NOWHERE = { date: null, time: null, location_name: null };
const wedding = (event_date: string | null, civil: string | null = null): WeddingDates => ({
  event_date,
  event_time: null,
  location_name: null,
  church: NOWHERE,
  city_hall: { ...NOWHERE, date: civil },
});
const dueOf = (dates: WeddingDates, today: string, title: string) =>
  usualTasks(dates, today).find((task) => task.title === title)?.due_date;

beforeEach(() => setCurrentLang("en"));

describe("the usual tasks", () => {
  it("are counted back from the wedding, the papers from the civil ceremony", () => {
    const dates = wedding("2028-09-16", "2028-09-14");
    expect(dueOf(dates, "2027-01-01", "Decide who sits where")).toBe("2028-09-02");
    expect(dueOf(dates, "2027-01-01", "Take the papers for the civil ceremony to City Hall")).toBe("2028-08-31");
    expect(dueOf(dates, "2027-01-01", "Thank the guests")).toBe("2028-09-30");
  });

  it("never start out late, nor fall after the wedding they prepare", () => {
    expect(dueOf(wedding("2027-03-01"), "2027-01-01", "Ask your godparents")).toBe("2027-01-15");
    expect(dueOf(wedding("2027-01-05"), "2027-01-01", "Ask your godparents")).toBe("2027-01-05");
  });

  it("have no days without a wedding ahead", () => {
    for (const day of [null, "2026-01-01"])
      expect(usualTasks(wedding(day), "2027-01-01").every(({ due_date }) => due_date === null)).toBe(true);
  });

  it("aren't offered twice, whichever language they were added in", () => {
    const offered = usualTasks(wedding(null), "2027-01-01", ["Order the rings", "Vorbește cu nașii"]);
    expect(offered).toHaveLength(usualTasks(wedding(null), "2027-01-01").length - 2);
    expect(offered.map(({ title }) => title)).not.toContain("Ask your godparents");
  });

  it("count as added once several are there, not for one written by hand", () => {
    const all = usualTasks(wedding(null), "2027-01-01").map(({ title }) => title);
    expect(hasUsualTasks(all)).toBe(true);
    expect(hasUsualTasks(["Order the rings", "Something of ours"])).toBe(false);
  });
});

describe("adding several tasks", () => {
  beforeEach(signIn);

  it("is one change, undone at once", async () => {
    const tasks = usualTasks(wedding("2099-06-12"), "2027-01-01");
    const { added, change_id } = await ok("manyTasks", "POST", { body: { tasks } });
    expect(added).toBe(tasks.length);
    expect(await ok("tasks", "GET")).toHaveLength(tasks.length);
    const [entry] = await ok("history", "GET");
    expect(entry.summary).toBe(`Added ${tasks.length} tasks`);
    await ok("undo", "POST", at(change_id));
    expect(await ok("tasks", "GET")).toHaveLength(0);
  });

  it("refuses an empty list", async () => {
    expect((await call("manyTasks", "POST", { body: { tasks: [] } })).status).toBe(422);
  });
});
