"use client";

import { useState, type ReactNode } from "react";

import { CalendarEditor } from "@/features/calendar/ui/CalendarEditor";
import { lineAnchor } from "@/features/expenses/model/payment-report";
import { PaidButton } from "@/features/expenses/ui/PaidButton";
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

/** Where a row leads: a payment to its line of the budget, the last day for answers to who hasn't answered. */
function hrefOf({ moment, toPay }: UpcomingItem): string {
  if (toPay) return `/expenses#${lineAnchor(toPay.line)}`;
  return moment === "deadline" ? "/guests?rsvp_status=pending" : "/event";
}

/** Opens a to-do right here; the rest lead to their page. */
function Opener({ item, onOpen, children }: { item: UpcomingItem; onOpen: () => void; children: ReactNode }) {
  if (item.kind === "task")
    return (
      <button type="button" onClick={onOpen}>
        {children}
      </button>
    );
  return <PlannerLink href={hrefOf(item)}>{children}</PlannerLink>;
}

/** What a row can do: open what it is about, or show again what was paid. */
interface Doing {
  onOpen: (item: UpcomingItem) => void;
  onPaid: () => void;
}

function UpcomingRow({ item, onOpen, onPaid }: { item: UpcomingItem } & Doing) {
  const { title, detail, date, toPay } = item;
  const kind = kindOf(item);
  return (
    <li className={toPay && "has-paid"}>
      <Opener item={item} onOpen={() => onOpen(item)}>
        <span className={`upcoming-kind kind-${kind}`}>{kindName(kind)}</span>
        <span className="upcoming-title">
          {title}
          {detail && <small>{detail}</small>}
        </span>
        <span className={`upcoming-due${date !== null && daysUntil(date) < 0 ? " is-overdue" : ""}`}>
          {date ? `${formatDate(date)} · ${dueLabel(date)}` : t("No date")}
        </span>
      </Opener>
      {toPay && <PaidButton toPay={toPay} onSaved={onPaid} />}
    </li>
  );
}

function UpcomingRows({ items, ...doing }: { items: UpcomingItem[] } & Doing) {
  return (
    <ul className="upcoming-list">
      {items.map((item) => (
        <UpcomingRow key={item.key} item={item} {...doing} />
      ))}
    </ul>
  );
}

/** What is late, on one line until it is opened, so that it doesn't push away what is next. */
function LateItems({ items, ...doing }: { items: UpcomingItem[] } & Doing) {
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  return (
    <div className="upcoming-late">
      <button className="link-button is-late" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {tn(items.length, "{n} overdue", "{n} overdue items")}
      </button>
      {open && <UpcomingRows items={items} {...doing} />}
    </div>
  );
}

function NextItems({ items, ...doing }: { items: UpcomingItem[] } & Doing) {
  const [all, setAll] = useState(false);
  const more = items.length - SHOWN;
  return (
    <>
      <UpcomingRows items={all ? items : items.slice(0, SHOWN)} {...doing} />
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
      <LateItems items={late} onOpen={open} onPaid={reload} />
      {next.length > 0 && <NextItems items={next} onOpen={open} onPaid={reload} />}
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
