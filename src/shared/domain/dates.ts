/** The numbers of a YYYY-MM-DD date; the first day for a YYYY-MM month. */
export function dateParts(iso: string): [year: number, month: number, day: number] {
  const [year = 0, month = 1, day = 1] = iso.split("-").map(Number);
  return [year, month, day];
}

/** The day this many days after another. */
export function addDays(day: string, days: number): string {
  const [year, month, date] = dateParts(day);
  return new Date(Date.UTC(year, month - 1, date + days)).toISOString().slice(0, 10);
}

/** How many days it is from one day to another; negative when it is earlier. */
export const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** The days the app takes; any other is a mistyped year. */
export const FIRST_DAY = "2000-01-01";
export const LAST_DAY = "2100-12-31";

/** A day whose year was typed with two digits, "0027-05-28", in this century; any other as it is. */
export const inThisCentury = (day: string): string => day.replace(/^00(?=\d\d-)/, "20");

// Sweden writes its dates as YYYY-MM-DD.
const todayIn = (timeZone: string, now: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone }).format(now);

/** Today's date in Romania as YYYY-MM-DD, wherever the server runs (Vercel's clock is UTC). */
export const todayInRomania = (now: Date = new Date()): string => todayIn("Europe/Bucharest", now);

/** The latest day it already is somewhere: what is dated later is in the future for everyone. */
export const latestToday = (now: Date = new Date()): string => todayIn("Pacific/Kiritimati", now);

/** The earliest day it still is somewhere: an earlier one is over for everyone. */
export const earliestToday = (now: Date = new Date()): string => todayIn("Etc/GMT+12", now);

/** The link takes answers (first ones and changes) until this many days before the event. */
export const ANSWER_CHANGE_DAYS = 30;

/** The last day the link takes an answer: the event date minus ANSWER_CHANGE_DAYS. */
export function answerChangeDeadline(eventDate: string | null): string | null {
  if (!eventDate) return null;
  return addDays(eventDate, -ANSWER_CHANGE_DAYS);
}
