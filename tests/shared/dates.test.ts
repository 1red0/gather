/** Which days the app takes, and whose today counts. */
import { describe, expect, it } from "vitest";

import { earliestToday, inThisCentury, latestToday, todayInRomania } from "@/shared/domain/dates";
import { day } from "@/shared/domain/schemas/fields";

describe("dates", () => {
  it("reads a year typed with two digits as one of this century", () => {
    expect(inThisCentury("0027-05-28")).toBe("2027-05-28");
    expect(inThisCentury("2027-05-28")).toBe("2027-05-28");
    expect(inThisCentury("0202-05-01")).toBe("0202-05-01");
    expect(inThisCentury("")).toBe("");
  });

  it("refuses a mistyped year", () => {
    for (const wrong of ["0027-05-28", "0202-05-01", "1990-05-01", "2101-01-01"])
      expect(day.safeParse(wrong).success, wrong).toBe(false);
    expect(day.parse("2027-05-28")).toBe("2027-05-28");
  });

  it("knows the day in Romania, and the first and last one anywhere", () => {
    const evening = new Date("2026-12-30T22:30:00Z");
    expect(todayInRomania(evening)).toBe("2026-12-31");
    expect(earliestToday(evening)).toBe("2026-12-30");
    expect(latestToday(evening)).toBe("2026-12-31");
    expect(latestToday(new Date("2026-12-30T11:00:00Z"))).toBe("2026-12-31");
  });
});
