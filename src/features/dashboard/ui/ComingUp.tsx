"use client";

import { useState, type ReactNode } from "react";

import { CalendarEditor } from "@/features/calendar/ui/CalendarEditor";
import type { ApiRecord } from "@/shared/client/api";
import { daysUntil, dueLabel, formatDate } from "@/shared/client/format";
import type { PlannerData } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";
import { PanelHeading } from "@/shared/ui/Panel";
import { PlannerLink } from "@/shared/ui/PlannerLink";

import type { Upcoming, UpcomingItem } from "../model/upcoming";

/** How many of the next things show before the rest is asked for. */
const SHOWN = 6;

type Kind = "event" | "task" | "payment";
const kindOf = ({ kind }: UpcomingItem): Kind => (kind === "event" || kind === "task" ? kind : "payment");
const kindName = (kind: Kind) => {
  if (kind === "event") return t("Wedding");
  return kind === "task" ? t("To-do") : t("Payment");
};

/** Opens a to-do or a payment right here; the wedding's dates lead to their page, the last day for answers to who hasn't answered. */
function Opener({ item, onOpen, children }: { item: UpcomingItem; onOpen: () => void; children: ReactNode }) {
  if (item.record)
    return (
      <button type="button" onClick={onOpen}>
        {children}
      </button>
    );
  const href = item.moment === "deadline" ? "/guests?rsvp_status=pending" : "/event";
  return <PlannerLink href={href}>{children}</PlannerLink>;
}

function UpcomingRow({ item, onOpen }: { item: UpcomingItem; onOpen: () => void }) {
  const { title, detail, date } = item;
  const kind = kindOf(item);
  return (
    <li>
      <Opener item={item} onOpen={onOpen}>
        <span className={`upcoming-kind kind-${kind}`}>{kindName(kind)}</span>
        <span className="upcoming-title">
          {title}
          {detail && <small>{detail}</small>}
        </span>
        <span className={`upcoming-due${date !== null && daysUntil(date) < 0 ? " is-overdue" : ""}`}>
          {date ? `${formatDate(date)} · ${dueLabel(date)}` : t("No date")}
        </span>
      </Opener>
    </li>
  );
}

function UpcomingRows({ items, onOpen }: { items: UpcomingItem[]; onOpen: (item: UpcomingItem) => void }) {
  return (
    <ul className="upcoming-list">
      {items.map((item) => (
        <UpcomingRow key={item.key} item={item} onOpen={() => onOpen(item)} />
      ))}
    </ul>
  );
}

/** What is late, on one line until it is opened, so that it doesn't push away what is next. */
function LateItems({ items, onOpen }: { items: UpcomingItem[]; onOpen: (item: UpcomingItem) => void }) {
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  return (
    <div className="upcoming-late">
      <button className="link-button is-late" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {tn(items.length, "{n} overdue", "{n} overdue items")}
      </button>
      {open && <UpcomingRows items={items} onOpen={onOpen} />}
    </div>
  );
}

function NextItems({ items, onOpen }: { items: UpcomingItem[]; onOpen: (item: UpcomingItem) => void }) {
  const [all, setAll] = useState(false);
  const more = items.length - SHOWN;
  return (
    <>
      <UpcomingRows items={all ? items : items.slice(0, SHOWN)} onOpen={onOpen} />
      {more > 0 && (
        <button className="link-button upcoming-more" type="button" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? t("Show fewer") : tn(more, "{n} more", "{n} more items")}
        </button>
      )}
    </>
  );
}

const NothingAhead = () => (
  <p className="panel-empty">
    {t("Nothing pending.")} <PlannerLink href="/tasks">{t("Add a task")}</PlannerLink>{" "}
    {t("or set payment due dates on your vendors.")}
  </p>
);

/** The wedding's dates, the to-dos and the payments still ahead. */
export function ComingUp({
  upcoming: { late, next },
  data,
  today,
  reload,
}: {
  upcoming: Upcoming;
  data: PlannerData;
  today: string;
  reload: () => void;
}) {
  const [opened, setOpened] = useState<UpcomingItem["record"]>();
  const open = (item: UpcomingItem) => setOpened(item.record);
  const records: ApiRecord[] = opened ? data[opened.resource] : [];
  const record = records.find(({ id }) => id === opened?.id);
  return (
    <section className="insight-panel">
      <PanelHeading
        eyebrow={t("NEXT UP")}
        icon="event"
        title={t("Coming up")}
        aside={<PlannerLink href="/calendar">{t("Open the calendar")}</PlannerLink>}
      />
      <LateItems items={late} onOpen={open} />
      {next.length > 0 && <NextItems items={next} onOpen={open} />}
      {!late.length && !next.length && <NothingAhead />}
      {opened && record && (
        <CalendarEditor
          editing={{ key: opened.resource, record }}
          data={data}
          day={today}
          onClose={() => setOpened(undefined)}
          onSaved={() => {
            setOpened(undefined);
            reload();
          }}
        />
      )}
    </section>
  );
}
