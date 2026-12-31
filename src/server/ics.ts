/** Calendar files (iCalendar, RFC 5545), as every phone's calendar reads them. */
import { addDays, dateParts } from "@/shared/domain/dates";

export interface CalendarEntry {
  /** The same for as long as it is about the same thing, so that a calendar replaces it. */
  uid: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM in Romania; without one it takes the whole day. */
  time?: string | null | undefined;
  /** How long it lasts, when it has an hour. */
  hours?: number;
  place?: string | null;
  notes?: string | null;
  link?: string | null;
}

const HOUR = 60 * 60 * 1000;
const ZONE = "Europe/Bucharest";

const inRomania = new Intl.DateTimeFormat("sv-SE", { timeZone: ZONE, dateStyle: "short", timeStyle: "medium" });

/** The moment a clock in Romania shows this day and hour. */
function momentOf(day: string, time: string): number {
  const [year, month, date] = dateParts(day);
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  const asked = Date.UTC(year, month - 1, date, hours, minutes);
  // How far ahead that clock is, tried again in case it changes to or from summer time in between.
  const aheadAt = (moment: number) => Date.parse(`${inRomania.format(moment).replace(" ", "T")}Z`) - moment;
  return asked - aheadAt(asked - aheadAt(asked));
}

const plainDay = (day: string) => day.replaceAll("-", "");
const stamp = (moment: number) => `${new Date(moment).toISOString().slice(0, 19).replaceAll(/[-:]/g, "")}Z`;
const escaped = (text: string) => text.replaceAll(/[\\;,]/g, String.raw`\$&`).replaceAll(/\r\n|\r|\n/g, String.raw`\n`);

/** A line has at most 75 bytes; what is left goes on under it, after a space. */
function folded(line: string): string {
  const lines: string[] = [];
  let current = "";
  for (const letter of line) {
    if (Buffer.byteLength(current + letter) > 75) {
      lines.push(current);
      current = " ";
    }
    current += letter;
  }
  return [...lines, current].join("\r\n");
}

function whenLines({ date, time, hours = 1 }: CalendarEntry): string[] {
  if (!time)
    return [
      `DTSTART;VALUE=DATE:${plainDay(date)}`,
      `DTEND;VALUE=DATE:${plainDay(addDays(date, 1))}`,
      "TRANSP:TRANSPARENT",
    ];
  const start = momentOf(date, time);
  return [`DTSTART:${stamp(start)}`, `DTEND:${stamp(start + hours * HOUR)}`];
}

const entryLines = (entry: CalendarEntry, now: number): string[] => [
  "BEGIN:VEVENT",
  `UID:${entry.uid}@gather`,
  `DTSTAMP:${stamp(now)}`,
  ...whenLines(entry),
  `SUMMARY:${escaped(entry.title)}`,
  ...(entry.place ? [`LOCATION:${escaped(entry.place)}`] : []),
  ...(entry.notes ? [`DESCRIPTION:${escaped(entry.notes)}`] : []),
  ...(entry.link ? [`URL:${entry.link.replaceAll(/\s/g, "")}`] : []),
  "END:VEVENT",
];

/** For a calendar that is followed: its name, and to look for news every few hours. */
const followedLines = (name: string) => [
  `X-WR-CALNAME:${escaped(name)}`,
  "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
  "X-PUBLISHED-TTL:PT6H",
];

/** The whole file; with a name, one that an app follows. */
export function toIcs(
  entries: CalendarEntry[],
  { name, now = Date.now() }: { name?: string; now?: number } = {},
): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Gather//Wedding planner//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...(name === undefined ? [] : followedLines(name)),
    ...entries.flatMap((entry) => entryLines(entry, now)),
    "END:VCALENDAR",
  ];
  return `${lines.map(folded).join("\r\n")}\r\n`;
}

/** Shown, not downloaded: an iPhone then offers to add it to the calendar at once. */
export const icsResponse = (filename: string, ics: string): Response =>
  new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
