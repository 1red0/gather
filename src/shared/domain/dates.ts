/** The numbers of a YYYY-MM-DD date; the first day for a YYYY-MM month. */
export function dateParts(iso: string): [year: number, month: number, day: number] {
  const [year = 0, month = 1, day = 1] = iso.split("-").map(Number);
  return [year, month, day];
}

/** Today's date in Romania as YYYY-MM-DD, wherever the server runs (Vercel's clock is UTC). */
export function todayInRomania(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Bucharest",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** The link takes answers (first ones and changes) until this many days before the event. */
export const ANSWER_CHANGE_DAYS = 30;

/** The last day the link takes an answer: the event date minus ANSWER_CHANGE_DAYS. */
export function answerChangeDeadline(eventDate: string | null): string | null {
  if (!eventDate) return null;
  const [year, month, day] = dateParts(eventDate);
  return new Date(Date.UTC(year, month - 1, day - ANSWER_CHANGE_DAYS)).toISOString().slice(0, 10);
}
