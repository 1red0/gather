/** The order in which the places of a wedding are visited. */

interface Moment {
  date: string | null;
  time: string | null;
}

/** Places without a day go after those with one. */
const LAST = "9999";

/** By day, and by the hour on a day where every place has one; else they stay in the order given. */
export function inDayOrder<Place extends Moment>(places: Place[]): Place[] {
  const days = Map.groupBy(places, ({ date }) => date ?? LAST);
  return [...days]
    .toSorted(([one], [other]) => one.localeCompare(other))
    .flatMap(([, sameDay]) =>
      sameDay.every(({ time }) => time)
        ? sameDay.toSorted((a, b) => (a.time ?? "").localeCompare(b.time ?? ""))
        : sameDay,
    );
}

/** Whether something is known to happen after something else: on a later day, or later on the same one. */
export function isAfter(one: Moment, other: Moment): boolean {
  if (!one.date || !other.date) return false;
  if (one.date !== other.date) return one.date > other.date;
  return Boolean(one.time && other.time && one.time > other.time);
}
