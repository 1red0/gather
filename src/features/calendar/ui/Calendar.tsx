"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { readyToPrice } from "@/features/expenses/model/item-money";
import { usePlannerData } from "@/features/records/hooks/usePlannerData";
import type { ApiRecord } from "@/shared/client/api";
import { todayIso } from "@/shared/client/format";
import type { PlannerData } from "@/shared/domain/records";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { t } from "@/shared/i18n";
import { Loading } from "@/shared/ui/Loading";
import { PageTitle } from "@/shared/ui/PageTitle";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { DEMO } from "@/shared/ui/PlannerLink";

import { useCalendarItems } from "../hooks/useCalendarItems";
import { useItemMove } from "../hooks/useItemMove";
import { useShownMonth } from "../hooks/useShownMonth";
import { useTicks } from "../hooks/useTicks";
import { monthOf, nearestDay, type CalendarItem, type WeddingDates } from "../model/calendar";
import { AgendaPanel, EmptyAgenda } from "./AgendaPanel";
import { CalendarAgenda } from "./CalendarAgenda";
import { CalendarBar } from "./CalendarBar";
import { CalendarEditor, type Editing } from "./CalendarEditor";
import { CalendarMonth } from "./CalendarMonth";

function CalendarContent({ data, event, reload }: { data: PlannerData; event: WeddingDates; reload: () => void }) {
  const { canEdit, demo } = usePlanner();
  const router = useRouter();
  const today = todayIso();
  const shown = useShownMonth(today);
  const { month, selected } = shown;
  const { items, hidden, toggleKind } = useCalendarItems(data, event);
  const { ticking, tick } = useTicks(data.tasks, reload);
  const move = useItemMove(reload);
  const [editing, setEditing] = useState<Editing | null>(null);
  const listed = items.filter((item) => (selected ? item.date === selected : monthOf(item.date) === month));

  function open({ record }: CalendarItem) {
    if (!record) return router.push(demo ? `${DEMO}/event` : "/event");
    const records: ApiRecord[] = data[record.resource];
    setEditing({ key: record.resource, record: records.find(({ id }) => id === record.id) ?? null });
  }

  return (
    <>
      <CalendarBar shown={shown} today={today} hidden={hidden} onToggleKind={toggleKind} />
      <div className="calendar-layout">
        <CalendarMonth
          month={month}
          items={items}
          today={today}
          selected={selected}
          canEdit={canEdit}
          onSelect={shown.toggleDay}
          onMonth={shown.showMonth}
          onOpen={open}
          onMove={(item, day) => void move(item, day)}
        />
        <AgendaPanel
          selected={selected}
          undated={data.tasks.filter((task) => !task.due_date && !task.done).length}
          onWholeMonth={() => shown.showDay(null)}
          onAddTask={() => setEditing({ key: "tasks", record: null })}
        >
          {listed.length ? (
            <CalendarAgenda
              items={listed}
              today={today}
              day={selected}
              ticking={ticking}
              onOpen={open}
              onTick={(item) => void tick(item)}
            />
          ) : (
            <EmptyAgenda
              selected={selected}
              nearest={nearestDay(items, month)}
              today={today}
              onShow={shown.toggleDay}
            />
          )}
        </AgendaPanel>
      </div>
      {editing && (
        <CalendarEditor
          editing={editing}
          data={data}
          day={selected ?? today}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </>
  );
}

export function Calendar() {
  const { data, error, reload } = usePlannerData();
  const event = useLoaded<WeddingDates>("/api/v1/event", t("Could not load the planning data."));
  const { exchangeRate } = usePlanner();
  return (
    <section className="page-content" aria-labelledby="calendar-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("DAY BY DAY")}</p>
          <PageTitle id="calendar-title">{t("Calendar")}</PageTitle>
          <p className="page-description">
            {t("What is coming up and what has passed: the wedding, to-dos and payments. Pick a day to see it.")}
          </p>
        </div>
      </div>
      {data && event.data && readyToPrice(data, exchangeRate) ? (
        <CalendarContent data={data} event={event.data} reload={reload} />
      ) : (
        <Loading variant="cards" rows={4} error={error ?? event.error} onRetry={error ? reload : event.reload} />
      )}
    </section>
  );
}
