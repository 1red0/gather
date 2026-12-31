/** What a member's calendar app gets: the ceremonies, the tasks left and the payments left, without amounts or names of people. */
import { buildExpenseReport } from "@/features/expenses/model/expense-report";
import { dataInRon } from "@/features/expenses/model/item-money";
import { buildPaymentReport } from "@/features/expenses/model/payment-report";
import { getEventDetails } from "@/features/event/server/event";
import { getOverview } from "@/features/records/server/overview";
import type { DB } from "@/server/db";
import { type CalendarEntry, toIcs } from "@/server/ics";
import { FALLBACK_RATE } from "@/shared/domain/currency";
import type { PlannerData } from "@/shared/domain/records";
import { type Lang, translator } from "@/shared/i18n";

import { MOMENT_TITLE, weddingMoments } from "../model/moments";

type Translate = ReturnType<typeof translator>;

const taskEntries = ({ tasks }: Pick<PlannerData, "tasks">): CalendarEntry[] =>
  tasks.flatMap(({ id, title, done, due_date, due_time }) =>
    done || due_date === null ? [] : [{ uid: `task-${id}`, title, date: due_date, time: due_time }],
  );

function paymentEntries(data: PlannerData, t: Translate): CalendarEntry[] {
  // Only what is left and when is read from it, so any rate does.
  const priced = dataInRon(data, FALLBACK_RATE.rate, "RON");
  const { lines } = buildPaymentReport(priced, buildExpenseReport(priced, String));
  return lines
    .filter(({ status }) => status !== "paid")
    .flatMap(({ resource, id, item, dues }) =>
      dues.flatMap(({ date, planned }) =>
        date === null
          ? []
          : [{ uid: `due-${resource}-${id}-${planned ?? "rest"}`, title: `${t("Payment due")}: ${item}`, date }],
      ),
    );
}

export async function calendarFeed(
  db: DB,
  { wedding, seesBudget, lang }: { wedding: { id: number; name: string }; seesBudget: boolean; lang: Lang },
): Promise<string> {
  const t = translator(lang);
  const [overview, event] = await Promise.all([getOverview(db), getEventDetails(db)]);
  // The lists as the screens get them (openapi/answers).
  const data = overview as PlannerData;
  const moments = weddingMoments(event).map(({ moment, date, time, location_name }) => ({
    uid: `event-${moment}`,
    title: t(MOMENT_TITLE[moment]),
    date,
    time,
    place: location_name,
  }));
  const entries = [...moments, ...taskEntries(data), ...(seesBudget ? paymentEntries(data, t) : [])];
  return toIcs(
    entries.map((entry) => ({ ...entry, uid: `${wedding.id}-${entry.uid}` })),
    { name: wedding.name },
  );
}
