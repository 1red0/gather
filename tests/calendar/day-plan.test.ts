/** The wedding day hour by hour. */
import { beforeEach, describe, expect, it } from "vitest";

import { dayLines } from "@/features/day-plan/model/day-plan";
import { buildDayPlanPdf } from "@/features/day-plan/pdf/day-plan-pdf";
import type { WeddingDates } from "@/shared/client/event-details";
import type { DayMoment } from "@/shared/domain/records";

import { signIn } from "../support/accounts";
import { at, call, ok } from "../support/api";
import { FONTS, pageTexts } from "../support/pdf";

const DAY = "2099-06-12";
const event: WeddingDates = {
  event_date: DAY,
  event_time: "18:00",
  location_name: "Casa Lac",
  church: { date: null, time: "16:00", location_name: "Biserica" },
  city_hall: { date: "2099-06-10", time: "12:00", location_name: "Primăria" },
};
const moment = (id: number, time: string, title: string, more: Partial<DayMoment> = {}): DayMoment => ({
  id,
  time,
  title,
  place: null,
  assignee: null,
  details: null,
  ...more,
});

describe("the plan of the wedding day", () => {
  it("goes from the morning into the night, among that day's ceremonies", () => {
    const lines = dayLines(
      [moment(1, "00:30", "Cake"), moment(2, "21:00", "Dance"), moment(3, "09:00", "Hair")],
      event,
    );
    expect(lines.map(({ time, title }) => `${time} ${title}`)).toEqual([
      "09:00 Hair",
      "16:00 Cununia religioasă",
      "18:00 Petrecerea",
      "21:00 Dance",
      "00:30 Cake",
    ]);
  });

  it("leaves out a ceremony without an hour", () => {
    const without = { ...event, event_time: null, church: { ...event.church, time: null } };
    expect(dayLines([], without)).toEqual([]);
  });

  it("becomes a PDF, on more pages when it is long", async () => {
    const long = Array.from({ length: 60 }, (_, index) =>
      moment(index, "10:00", "Fotografii în parc", {
        place: "Parcul central",
        assignee: "Nașii",
        details: "Două\nrânduri",
      }),
    );
    const input = { lines: dayLines(long, event), weddingName: "Nunta Ana și Dan", generatedOn: "2099-01-01" };
    const pages = await pageTexts(await buildDayPlanPdf(input, FONTS));
    expect(pages.length).toBeGreaterThan(2);
    for (const words of ["Fotografii în parc", "Parcul central", "Nașii", "rânduri"]) expect(pages[1]).toContain(words);
    expect(pages[0]).toContain("Nunta Ana și Dan");
    expect(await pageTexts(await buildDayPlanPdf({ ...input, lines: [], weddingName: null }, FONTS))).toHaveLength(1);
  });
});

describe("the moments of the wedding day", () => {
  beforeEach(signIn);

  it("are kept in the history, and a deleted one comes back", async () => {
    const { id } = await ok("dayMoments", "POST", { body: { time: "21:00", title: "First dance" } });
    await ok("dayMoment", "PATCH", { ...at(id), body: { place: "Dance floor" } });
    expect(await ok("dayMoments", "GET")).toEqual([moment(id, "21:00", "First dance", { place: "Dance floor" })]);
    await ok("dayMoment", "DELETE", at(id));
    const [entry] = await ok("history", "GET");
    expect(entry.summary).toBe('Deleted moment "First dance"');
    await ok("undo", "POST", at(entry.id));
    expect(await ok("dayMoments", "GET")).toHaveLength(1);
  });

  it("need an hour that exists", async () => {
    for (const time of ["25:00", "9", null, undefined])
      expect((await call("dayMoments", "POST", { body: { time, title: "Cake" } })).status).toBe(422);
  });
});
