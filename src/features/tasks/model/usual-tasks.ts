/** What nearly every couple has to do, and how long before the wedding: a list to start from. */
import type { WeddingDates } from "@/shared/client/event-details";
import { addDays } from "@/shared/domain/dates";
import { LANGS, t, translator } from "@/shared/i18n";

interface UsualTask {
  title: string;
  /** Days before the wedding; negative for after it. */
  before: number;
  /** Counted from the civil ceremony, when that is on another day. */
  civil?: boolean;
}

const USUAL_TASKS: UsualTask[] = [
  { title: "Agree on a budget and roughly how many guests", before: 365 },
  { title: "Visit restaurants and book one", before: 360 },
  { title: "Ask your godparents", before: 330 },
  { title: "Book the church and talk to the priest", before: 300 },
  { title: "Book the photographer and the videographer", before: 300 },
  { title: "Book the band or the DJ", before: 300 },
  { title: "Choose the dress and the suit", before: 240 },
  { title: "Choose the flowers and the decor", before: 180 },
  { title: "Write the whole guest list, with phone numbers", before: 150 },
  { title: "Book hair and make-up", before: 120 },
  { title: "Order the rings", before: 90 },
  { title: "Send the invitations", before: 90 },
  { title: "Taste the menu and settle it with the restaurant", before: 60 },
  { title: "Order the cake and the candy bar", before: 60 },
  { title: "Ask City Hall which papers it needs and when to bring them", before: 60, civil: true },
  { title: "Call the guests who haven't answered", before: 30 },
  { title: "Last fitting for the dress and the suit", before: 21 },
  { title: "Take the papers for the civil ceremony to City Hall", before: 14, civil: true },
  { title: "Decide who sits where", before: 14 },
  { title: "Tell the restaurant the final number of guests", before: 7 },
  { title: "Agree on the hours of the day with every vendor", before: 7 },
  { title: "Get the rings, the papers and the clothes ready", before: 1 },
  { title: "Thank the guests", before: -14 },
];

/** What should have been done by now is put this many days ahead instead of starting out late. */
const DAYS_TO_CATCH_UP = 14;

export interface DatedTask {
  title: string;
  due_date: string | null;
}

/** What of the list isn't among `titles` yet, with days counted back from the wedding; without days while no date is ahead. */
export function usualTasks({ event_date, city_hall }: WeddingDates, today: string, titles: string[] = []): DatedTask[] {
  const there = alreadyThere(new Set(titles));
  const soon = addDays(today, DAYS_TO_CATCH_UP);
  const dayFor = ({ before, civil }: UsualTask): string | null => {
    const wedding = (civil && city_hall.date) || event_date;
    if (!wedding || wedding < today) return null;
    const day = addDays(wedding, -before);
    if (day >= today) return day;
    return soon < wedding ? soon : wedding;
  };
  return USUAL_TASKS.filter((task) => !there.includes(task))
    .map((task) => ({ title: t(task.title), due_date: dayFor(task) }))
    .toSorted((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? ""));
}

/** This many of them on the list mean that it was added; one or two may have been written by hand. */
const ADDED = 5;

/** Which of the list are among these titles, in whichever language they were added. */
const alreadyThere = (titles: ReadonlySet<string>): UsualTask[] =>
  USUAL_TASKS.filter(({ title }) => LANGS.some((lang) => titles.has(translator(lang)(title))));

/** Whether the list was added before. */
export const hasUsualTasks = (titles: string[]): boolean => alreadyThere(new Set(titles)).length >= ADDED;
