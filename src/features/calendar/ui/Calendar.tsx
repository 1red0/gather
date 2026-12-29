"use client";

import type { PlannerData } from "@/shared/domain/records";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { api, type ApiRecord } from "@/shared/client/api";
import {
  addMonths,
  CALENDAR_KINDS,
  calendarItems,
  monthOf,
  nearestDay,
  type CalendarItem,
  type CalendarKind,
  type WeddingDates,
} from "../model/calendar";
import { buildExpenseReport } from "@/features/expenses/model/expense-report";
import { buildPaymentReport } from "@/features/expenses/model/payment-report";
import { capitalize, formatDate, todayIso } from "@/shared/client/format";
import { dataInRon, readyToPrice } from "@/features/expenses/model/item-money";
import { resource } from "@/features/records/model/resources";
import { type ResourceKey } from "@/features/records/model/resource-config";
import { findChangeEntry } from "@/shared/client/undo";
import { FALLBACK_RATE } from "@/shared/domain/currency";
import { locale, t, tn } from "@/shared/i18n";

import { CalendarAgenda } from "./CalendarAgenda";
import { CalendarMonth } from "./CalendarMonth";
import { longDate } from "@/shared/client/event-details";
import { NavIcon } from "@/shared/ui/Icons";
import { Loading } from "@/shared/ui/Loading";
import { PageTitle, PanelTitle } from "@/shared/ui/PageTitle";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { DEMO, PlannerLink } from "@/shared/ui/PlannerLink";
import { RecordEditor } from "@/features/records/ui/RecordEditor";
import { useToast } from "@/shared/ui/Toast";
import { useAttachments } from "@/features/attachments/hooks/useAttachments";
import { usePlannerData } from "@/features/records/hooks/usePlannerData";
import { useToastAction } from "@/shared/hooks/useAction";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { useUndoChange } from "@/shared/hooks/useUndo";

const KIND_ICON: Record<CalendarKind, string> = { event: "rings", task: "tasks", due: "clock", paid: "check" };

const monthName = (month: string) =>
  capitalize(new Date(`${month}-01T12:00:00`).toLocaleDateString(locale(), { month: "long", year: "numeric" }));

/** What the form is open for: a record, or a new task. */
interface Editing {
  key: ResourceKey;
  record: ApiRecord | null;
}

function CalendarContent({ data, event, reload }: { data: PlannerData; event: WeddingDates; reload: () => void }) {
  const { currency, exchangeRate, formatMoney, canEdit, demo } = usePlanner();
  const showToast = useToast();
  const { run } = useToastAction();
  const sayUndo = useUndoChange(reload);
  const router = useRouter();
  const { files, reload: reloadFiles } = useAttachments();
  const today = todayIso();
  const [month, setMonth] = useState(() => monthOf(today));
  const [selected, setSelected] = useState<string | null>(null);
  const [hidden, setHidden] = useState<ReadonlySet<CalendarKind>>(new Set());
  const [editing, setEditing] = useState<Editing | null>(null);
  const [ticking, setTicking] = useState<ReadonlyMap<number, boolean>>(new Map());

  const rate = exchangeRate?.rate ?? FALLBACK_RATE.rate;
  const priced = dataInRon(data, rate, currency);
  const payments = buildPaymentReport(priced, buildExpenseReport(priced, formatMoney));
  const items = calendarItems(data, payments, event, { currency, rate, format: formatMoney }).filter(
    (item) => !hidden.has(item.kind),
  );
  const listed = items.filter((item) => (selected ? item.date === selected : monthOf(item.date) === month));
  const undated = data.tasks.filter((task) => !task.due_date && !task.done).length;
  const nearest = nearestDay(items, month);

  /** Another month, as a whole. */
  function showMonth(next: string) {
    setMonth(next);
    setSelected(null);
  }

  function select(day: string) {
    setSelected(day === selected ? null : day);
    setMonth(monthOf(day));
  }

  function toggleKind(kind: CalendarKind) {
    const next = new Set(hidden);
    if (!next.delete(kind)) next.add(kind);
    setHidden(next);
  }

  function open({ record }: CalendarItem) {
    if (!record) return router.push(demo ? `${DEMO}/event` : "/event");
    setEditing({
      key: record.resource,
      record: (data[record.resource] as ApiRecord[]).find(({ id }) => id === record.id) ?? null,
    });
  }

  async function tick({ record, done }: CalendarItem) {
    const { id } = record!;
    // Shown at once; the list has it for good after the reload.
    setTicking((current) => new Map(current).set(id, !done));
    const ticked = await run(
      () => api(`${resource("tasks").endpoint}/${id}`, { method: "PATCH", body: { done: !done } }),
      t("Could not update the task."),
    );
    if (ticked) reload();
    else forget(id);
  }

  function forget(id: number) {
    setTicking((current) => new Map([...current].filter(([other]) => other !== id)));
  }

  async function move({ record }: CalendarItem, day: string) {
    const { resource: key, id } = record!;
    await run(async () => {
      await api(`${resource(key).endpoint}/${id}`, { method: "PATCH", body: { due_date: day } });
      reload();
      sayUndo(t("Moved to {date}.", { date: formatDate(day) }), await findChangeEntry("update", id));
    }, t("Could not move this item."));
  }

  // Reloaded data that already has the tick.
  const settled = [...ticking].filter(([id, done]) => data.tasks.find((task) => task.id === id)?.done === done);
  if (settled.length) setTicking(new Map([...ticking].filter(([id]) => !settled.some(([other]) => other === id))));

  const kindLabel: Record<CalendarKind, string> = {
    event: t("Wedding"),
    task: t("To-do"),
    due: t("Payments due"),
    paid: t("Payments made"),
  };
  const config = editing && resource(editing.key);
  // A new task is for the day that is picked, or else today.
  const newTask = editing && !editing.record;
  const fields = config?.fields.map((field) =>
    newTask && field.name === "due_date" ? { ...field, default: selected ?? today } : field,
  );

  return (
    <>
      <div className="calendar-bar">
        <div className="calendar-months">
          <button
            className="icon-button"
            type="button"
            aria-label={t("Previous month")}
            title={t("Previous month")}
            onClick={() => showMonth(addMonths(month, -1))}
          >
            ‹
          </button>
          <h2 aria-live="polite">{monthName(month)}</h2>
          <button
            className="icon-button"
            type="button"
            aria-label={t("Next month")}
            title={t("Next month")}
            onClick={() => showMonth(addMonths(month, 1))}
          >
            ›
          </button>
          <button
            className="button button-secondary"
            type="button"
            onClick={() => {
              setMonth(monthOf(today));
              setSelected(today);
            }}
          >
            {t("Today")}
          </button>
        </div>
        <div className="calendar-kinds" role="group" aria-label={t("Show in the calendar")}>
          {CALENDAR_KINDS.map((kind) => (
            <button
              key={kind}
              type="button"
              className={`is-${kind}`}
              aria-pressed={!hidden.has(kind)}
              onClick={() => toggleKind(kind)}
            >
              <NavIcon name={KIND_ICON[kind]} />
              {kindLabel[kind]}
            </button>
          ))}
        </div>
      </div>
      <div className="calendar-layout">
        <CalendarMonth
          month={month}
          items={items}
          today={today}
          selected={selected}
          canEdit={canEdit}
          onSelect={select}
          onMonth={showMonth}
          onOpen={open}
          onMove={move}
        />
        <section className="insight-panel calendar-agenda" aria-labelledby="agenda-title">
          <div className="panel-heading">
            <div>
              <PanelTitle icon={selected ? "calendar" : "list"} id="agenda-title">
                {selected ? capitalize(longDate(selected)) : t("The whole month")}
              </PanelTitle>
              {selected && (
                <button className="link-button" type="button" onClick={() => setSelected(null)}>
                  {t("Show the whole month")}
                </button>
              )}
            </div>
            {canEdit && (
              <button
                className="button button-primary"
                type="button"
                onClick={() => setEditing({ key: "tasks", record: null })}
              >
                <span aria-hidden="true">+</span> {t("Add task")}
              </button>
            )}
          </div>
          <CalendarAgenda
            items={listed}
            today={today}
            day={selected}
            canEdit={canEdit}
            ticking={ticking}
            onOpen={open}
            onTick={tick}
          >
            <p className="panel-empty">
              {selected ? t("Nothing on this day.") : t("Nothing this month.")}{" "}
              {!selected && nearest && (
                <button className="link-button" type="button" onClick={() => select(nearest)}>
                  {nearest > today
                    ? t("Next: {date}", { date: formatDate(nearest) })
                    : t("Latest: {date}", { date: formatDate(nearest) })}
                </button>
              )}
            </p>
          </CalendarAgenda>
          {!selected && undated > 0 && (
            <p className="panel-note">
              {tn(undated, "{n} to-do has no date, so it isn't here.", "{n} to-dos have no date, so they aren't here.")}{" "}
              <PlannerLink href="/tasks">{t("All tasks")}</PlannerLink>
            </p>
          )}
        </section>
      </div>
      {editing && config && (
        <RecordEditor
          config={{ ...config, fields: fields! }}
          record={editing.record}
          records={data[editing.key]}
          confirmedGuests={data.guests.filter((guest) => guest.rsvp_status === "yes").length}
          readOnly={!canEdit}
          onClose={() => setEditing(null)}
          files={files}
          onFilesChanged={reloadFiles}
          onSaved={(message, isError) => {
            setEditing(null);
            showToast(message, isError);
            reloadFiles();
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
