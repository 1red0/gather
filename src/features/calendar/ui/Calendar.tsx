"use client";

import type { WeddingDates } from "@/shared/client/event-details";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { readyToPrice } from "@/features/expenses/model/item-money";
import { usePlannerData } from "@/features/records/hooks/usePlannerData";
import type { ApiRecord } from "@/shared/client/api";
import type { PlannerData } from "@/shared/domain/records";
import { useToday } from "@/shared/hooks/useToday";
import { t } from "@/shared/i18n";
import { Loading } from "@/shared/ui/Loading";
import { PageTitle } from "@/shared/ui/PageTitle";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { DEMO } from "@/shared/ui/PlannerLink";

import { useCalendarItems } from "../hooks/useCalendarItems";
import { useItemDrag } from "../hooks/useItemDrag";
import { useItemMove } from "../hooks/useItemMove";
import { useShowAgenda } from "../hooks/useShowAgenda";
import { useShownMonth } from "../hooks/useShownMonth";
import { useTicks } from "../hooks/useTicks";
import { monthOf, nearestDay, type CalendarItem } from "../model/calendar";
import { AgendaPanel, EmptyAgenda, HiddenNote } from "./AgendaPanel";
import { CalendarAgenda } from "./CalendarAgenda";
import { CalendarBar } from "./CalendarBar";
import { CalendarEditor, type Editing } from "./CalendarEditor";
import { DotLegend } from "./CalendarKinds";
import { CalendarMonth } from "./CalendarMonth";
import { FollowDialog } from "./FollowDialog";

function CalendarContent({ data, event, reload }: { data: PlannerData; event: WeddingDates; reload: () => void }) {
  const { canEdit, demo } = usePlanner();
  const router = useRouter();
  const today = useToday();
  const shown = useShownMonth(today);
  const { month, selected } = shown;
  const { items, hiddenItems, hidden, toggleKind, showKinds } = useCalendarItems(data, event);
  const { ticking, tick } = useTicks(data.tasks, reload);
  const move = useItemMove(reload);
  const [editing, setEditing] = useState<Editing | null>(null);
  const drag = useItemDrag((item, day) => void move(item, day), shown.stepMonth);
  const agenda = useShowAgenda(selected);
  const isHere = (item: CalendarItem) => (selected ? item.date === selected : monthOf(item.date) === month);
  const listed = items.filter(isHere);
  const hiddenHere = hiddenItems.filter(isHere);

  function open({ record }: CalendarItem) {
    if (!record) return router.push(demo ? `${DEMO}/event` : "/event");
    const records: ApiRecord[] = data[record.resource];
    setEditing({ key: record.resource, record: records.find(({ id }) => id === record.id) ?? null });
  }

  return (
    <>
      <CalendarBar shown={shown} today={today} drag={drag} hidden={hidden} onToggleKind={toggleKind} />
      <div className="calendar-layout">
        <div>
          <CalendarMonth
            month={month}
            items={items}
            today={today}
            selected={selected}
            canEdit={canEdit}
            onSelect={shown.toggleDay}
            drag={drag}
            onMonth={shown.showMonth}
            onStep={shown.stepMonth}
            onOpen={open}
          />
          <DotLegend hidden={hidden} />
        </div>
        <AgendaPanel
          ref={agenda}
          selected={selected}
          isWeddingDay={selected !== null && selected === event.event_date}
          undated={data.tasks.filter((task) => !task.due_date && !task.done).length}
          onWholeMonth={() => shown.showDay(null)}
          onAddTask={() => setEditing({ key: "tasks", record: null })}
        >
          {listed.length > 0 && (
            <CalendarAgenda
              items={listed}
              today={today}
              day={selected}
              ticking={ticking}
              onOpen={open}
              onTick={(item) => void tick(item)}
            />
          )}
          {!listed.length && !hiddenHere.length && (
            <EmptyAgenda
              selected={selected}
              nearest={nearestDay(items, month)}
              today={today}
              onShow={shown.toggleDay}
            />
          )}
          <HiddenNote count={hiddenHere.length} onShow={() => showKinds(hiddenHere.map(({ kind }) => kind))} />
        </AgendaPanel>
      </div>
      {editing && (
        <CalendarEditor
          editing={editing}
          data={data}
          day={selected ?? today}
          onClose={() => setEditing(null)}
          onSaved={() => {
            // A new task is shown, whatever was hidden.
            if (!editing.record) showKinds(["task"]);
            setEditing(null);
            reload();
          }}
        />
      )}
    </>
  );
}

export function Calendar() {
  const { data, event, error, reload } = usePlannerData();
  const { exchangeRate, wedding, demo } = usePlanner();
  const [following, setFollowing] = useState(false);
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
        {wedding && !demo && (
          <div className="heading-actions">
            <button className="button button-secondary" type="button" onClick={() => setFollowing(true)}>
              {t("In your calendar")}
            </button>
          </div>
        )}
      </div>
      {following && wedding && <FollowDialog weddingId={wedding.id} onClose={() => setFollowing(false)} />}
      {data && event && readyToPrice(data, exchangeRate) ? (
        <CalendarContent data={data} event={event} reload={reload} />
      ) : (
        <Loading variant="cards" rows={4} error={error} onRetry={reload} />
      )}
    </section>
  );
}
