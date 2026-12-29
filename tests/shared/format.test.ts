/** How dates, amounts and texts are written. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  capitalize,
  daysUntil,
  dueLabel,
  formatDate,
  formatDateTime,
  humanize,
  todayIso,
} from "@/shared/client/format";
import { setCurrentLang } from "@/shared/i18n";

afterEach(() => {
  setCurrentLang("ro");
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("format", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2027, 0, 15, 12, 0));
  });

  it("humanizes values, translating known words", () => {
    setCurrentLang("en");
    expect(humanize(null)).toBe("Not set");
    expect(humanize(undefined)).toBe("Not set");
    expect(humanize("")).toBe("Not set");
    expect(humanize("photo_video_package")).toBe("Photo Video Package");
    setCurrentLang("ro");
    expect(humanize(null)).toBe("Necompletat");
    expect(humanize("vegetarian")).toBe("Vegetarian");
  });

  it("capitalizes", () => {
    expect(capitalize("ana")).toBe("Ana");
    expect(capitalize("")).toBe("");
  });

  it("knows today's date and counts days to a date", () => {
    expect(todayIso()).toBe("2027-01-15");
    expect(daysUntil("2027-01-15")).toBe(0);
    expect(daysUntil("2027-02-14")).toBe(30);
    expect(daysUntil("2027-01-10")).toBe(-5);
  });

  it("labels due dates", () => {
    setCurrentLang("en");
    expect(dueLabel("2027-01-15")).toBe("Due today");
    expect(dueLabel("2027-01-16")).toBe("Due tomorrow");
    expect(dueLabel("2027-01-20")).toBe("In 5 days");
    expect(dueLabel("2027-01-14")).toBe("1 day overdue");
    expect(dueLabel("2027-01-12")).toBe("3 days overdue");
    setCurrentLang("ro");
    expect(dueLabel("2027-01-15")).toBe("Scadent azi");
    expect(dueLabel("2027-02-14")).toBe("Peste 30 de zile");
  });

  it("formats dates in the interface language", () => {
    expect(formatDate(null)).toBe("");
    expect(formatDate(undefined)).toBe("");
    setCurrentLang("en");
    expect(formatDate("2027-06-12")).toBe("12 Jun 2027");
    expect(formatDateTime(new Date(2027, 5, 12, 18, 30).getTime())).toMatch(/12 Jun.*18:30/);
    setCurrentLang("ro");
    expect(formatDate("2027-06-12")).toMatch(/^12 iun\.? 2027$/);
  });
});
