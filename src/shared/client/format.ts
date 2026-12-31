import { locale, t, tn } from "@/shared/i18n";
import { dateParts, FIRST_DAY } from "@/shared/domain/dates";

export function humanize(value: unknown): string {
  if (value === null || value === undefined || value === "") return t("Not set");
  const words = plainText(value).replaceAll("_", " ");
  if (t(words) !== words) return t(words);
  return words.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

/** A field of a record as text; empty for one that isn't set or holds more than one value. */
export function plainText(value: unknown): string {
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean" ? String(value) : "";
}

export function capitalize(value: string): string {
  return value ? `${value.charAt(0).toUpperCase()}${value.slice(1)}` : value;
}

/** A moment's date as YYYY-MM-DD in the browser's time zone. */
export function isoDay(moment: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`;
}

/** Today's date as YYYY-MM-DD in the browser's time zone. */
export const todayIso = (): string => isoDay(new Date());

/** A day before today; not one whose year is still being typed. */
export const isPast = (day: string): boolean => day >= FIRST_DAY && day < todayIso();

/** "15 Jan 2027" for a YYYY-MM-DD date. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const [year, month, day] = dateParts(iso);
  return new Date(year, month - 1, day).toLocaleDateString(locale(), {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** "9 octombrie 2027": in full, as on an invitation. */
export function formatInvitationDate(iso: string): string {
  const [year, month, day] = dateParts(iso);
  return `${day} ${new Date(year, month - 1, day).toLocaleDateString(locale(), { month: "long" })} ${year}`;
}

/** The two lines of a postmark: "9 OCT" and "2027". */
export function formatPostmark(iso: string): [day: string, year: string] {
  const [year, month, day] = dateParts(iso);
  const name = new Date(year, month - 1, day).toLocaleDateString(locale(), { month: "short" });
  return [`${day} ${name.replace(".", "").toUpperCase()}`, String(year)];
}

/** "Octombrie 2027" for "2027-10". */
export const formatMonth = (month: string): string =>
  capitalize(new Date(`${month}-01T12:00:00`).toLocaleDateString(locale(), { month: "long", year: "numeric" }));

/** Whole days from today until a YYYY-MM-DD date (negative when past). */
export function daysUntil(iso: string): number {
  const [year, month, day] = dateParts(iso);
  const [ty, tm, td] = dateParts(todayIso());
  return Math.round((Date.UTC(year, month - 1, day) - Date.UTC(ty, tm - 1, td)) / 86_400_000);
}

/** "Today", "Tomorrow", "In 5 days", "3 days overdue". */
export function dueLabel(iso: string): string {
  const days = daysUntil(iso);
  if (days === 0) return t("Due today");
  if (days === 1) return t("Due tomorrow");
  if (days > 1) return tn(days, "In {n} day", "In {n} days");
  return tn(-days, "{n} day overdue", "{n} days overdue");
}

/** The heading over what happened on a day: "Today", "Yesterday", "Monday, 28 December 2026". */
export function dayHeading(iso: string): string {
  const days = daysUntil(iso);
  if (days === 0) return t("Today");
  if (days === -1) return t("Yesterday");
  const [year, month, day] = dateParts(iso);
  const written = new Date(year, month - 1, day).toLocaleDateString(locale(), {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return capitalize(written);
}

export const formatTime = (millis: number): string =>
  new Date(millis).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });

export function formatDateTime(millis: number): string {
  return new Date(millis).toLocaleString(locale(), {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}
