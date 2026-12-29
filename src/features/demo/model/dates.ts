/** Dates counted from today, so the demo never grows old. */

/** Ana & Mihai's day is a Saturday at least this many days away. */
const DAYS_AHEAD = 230;

/** The date this many days from now, as YYYY-MM-DD in local time. */
export function dayFromNow(days: number): string {
  const day = new Date();
  day.setDate(day.getDate() + days);
  return [day.getFullYear(), String(day.getMonth() + 1).padStart(2, "0"), String(day.getDate()).padStart(2, "0")].join(
    "-",
  );
}

export function demoWeddingDay(): string {
  return dayFromNow(DAYS_AHEAD + ((6 - new Date().getDay() - (DAYS_AHEAD % 7) + 14) % 7));
}
