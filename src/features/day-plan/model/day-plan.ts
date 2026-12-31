/** The wedding day hour by hour: what the couple planned, among the ceremonies and the party of the Event page. */
import { PLACE_NAME, type InvitationPlace, type WeddingDates } from "@/shared/client/event-details";
import type { DayMoment } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

export interface DayLine {
  key: string;
  time: string;
  title: string;
  place: string | null;
  assignee: string | null;
  details: string | null;
  /** The ceremony or party it is; these are changed on the Event page. */
  kind?: InvitationPlace["kind"];
  /** What the couple wrote themselves. */
  moment?: DayMoment;
}

/** Until this hour it is still the night of the wedding. */
const NIGHT_ENDS = "05:00";

/** Sorts 00:30 after 23:00, as the night goes. */
const inOrder = (time: string): string => (time < NIGHT_ENDS ? `1 ${time}` : `0 ${time}`);

/** The ceremonies and the party that are on the wedding day itself, with their hour. */
function eventLines(event: WeddingDates): DayLine[] {
  const party = { date: null, time: event.event_time, location_name: event.location_name };
  const places = [
    ["city_hall", event.city_hall],
    ["church", event.church],
    ["restaurant", party],
  ] as const;
  return places.flatMap(([kind, { date, time, location_name }]) =>
    time && (date === null || date === event.event_date)
      ? [
          {
            key: kind,
            kind,
            time,
            title: t(PLACE_NAME[kind]),
            place: location_name,
            assignee: null,
            details: null,
          },
        ]
      : [],
  );
}

/** Everything that day, from the morning to the end of the night. */
export function dayLines(moments: DayMoment[], event: WeddingDates): DayLine[] {
  const own = moments.map((moment): DayLine => {
    const { id, time, title, place, assignee, details } = moment;
    return { key: `moment-${id}`, time, title, place, assignee, details, moment };
  });
  return [...eventLines(event), ...own].sort((a, b) => inOrder(a.time).localeCompare(inOrder(b.time)));
}
