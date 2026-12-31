"use client";

import { useState } from "react";

import { hasSeatedGuests } from "@/features/records/model/downloads";
import { resource } from "@/features/records/model/resources";
import { RecordEditor } from "@/features/records/ui/RecordEditor";
import { EmptyArt } from "@/shared/appearance/Look";
import type { SeatingTable } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { DownloadCsvButton } from "@/shared/ui/DownloadCsvButton";
import { NavIcon } from "@/shared/ui/Icons";
import { Loading } from "@/shared/ui/Loading";
import { PageTitle } from "@/shared/ui/PageTitle";
import { useCanEdit } from "@/shared/ui/PlannerContext";
import { useToast } from "@/shared/ui/Toast";

import { useGuestDrop, type GuestDrop } from "../hooks/useGuestDrop";
import { useSeating, type LoadedSeating, type SeatingData } from "../hooks/useSeating";
import type { LastView, SeatingTab, TablesView } from "../hooks/last-view";
import { useTablesView } from "../hooks/useTablesView";
import { isWaiting, seatsNeeded, type Party } from "../model/seating";
import { ExportSeatingPdfButton } from "./ExportSeatingPdfButton";
import { RoomPlan } from "./room/RoomPlan";
import { NextGuests } from "./tables/NextGuests";
import { SeatActionBar } from "./tables/SeatActionBar";
import { TableCard } from "./tables/TableCard";
import { UnseatedPanel } from "./tables/UnseatedPanel";
import { RadioGroup } from "@/shared/ui/RadioGroup";

/** A finger scrolls instead of dragging a guest, so touch screens are only told to tap. */
const HowToSeat = () => (
  <>
    <span className="hint-pointer">
      {t(
        "Add your tables, then drag guests onto them, or tap a guest and choose a table. Plus-ones always move together.",
      )}
    </span>
    <span className="hint-touch">
      {t("Add your tables, then tap a guest and choose a table. Plus-ones always move together.")}
    </span>
  </>
);

function Heading({ seating: { tables, guests }, onAdd }: { seating: SeatingData; onAdd: () => void }) {
  const canEdit = useCanEdit();
  return (
    <div className="page-heading">
      <div>
        <p className="eyebrow">{t("A PLACE FOR EVERYONE")}</p>
        <PageTitle id="seating-title">{t("Tables & seating")}</PageTitle>
        <p className="page-description">
          {canEdit ? <HowToSeat /> : t("See who sits at each table, and who has no seat yet.")}
        </p>
      </div>
      <div className="heading-actions seating-actions no-print">
        <DownloadCsvButton path="/api/v1/export/seating" hasData={tables && hasSeatedGuests(tables, guests)} />
        <ExportSeatingPdfButton tables={tables} guests={guests} />
        {canEdit && (
          <button className="button button-primary" type="button" onClick={onAdd}>
            <span aria-hidden="true">+</span> {resource("tables").phrases.add}
          </button>
        )}
      </div>
    </div>
  );
}

const NoTables = () => (
  <div className="empty-state list-frame">
    <EmptyArt />
    <h2>{t("No tables yet")}</h2>
    <p>{t("Add tables first, then seat your guests here.")}</p>
  </div>
);

const ViewSwitch = ({ view, onChoose }: { view: TablesView; onChoose: (view: TablesView) => void }) => (
  <RadioGroup
    className="view-switch no-print"
    aria-label={t("Show tables as")}
    chosen={view}
    onPick={onChoose}
    options={(["list", "plan"] as const).map((value) => ({
      value,
      content: (
        <>
          <NavIcon name={value} />
          {value === "list" ? t("Table list") : t("Room plan")}
        </>
      ),
    }))}
  />
);

interface EditTable {
  onEditTable: (table: SeatingTable) => void;
}

function TableCards({ seating, drop, onEditTable }: EditTable & { seating: LoadedSeating; drop: GuestDrop }) {
  const canEdit = useCanEdit();
  // On a phone the cards are closed until tapped.
  const [open, setOpen] = useState<number[]>([]);
  const toggle = (id: number) =>
    setOpen((current) => (current.includes(id) ? current.filter((other) => other !== id) : [...current, id]));
  return (
    <div className="table-grid">
      {seating.tables.map((table) => (
        <TableCard
          key={table.id}
          table={table}
          seating={seating}
          canEdit={canEdit}
          onEdit={onEditTable}
          drop={drop}
          open={open.includes(table.id)}
          onToggle={() => toggle(table.id)}
        />
      ))}
    </div>
  );
}

/** A phone shows one at a time: who has no table, the tables, or the plan. */
function PhoneTabs({
  seating,
  shows: { tab, view },
  onPick,
}: {
  seating: LoadedSeating;
  shows: LastView;
  onPick: (change: Partial<LastView>) => void;
}) {
  const tabs = [
    {
      name: t("Not seated"),
      count: seatsNeeded(seating.parties.filter(isWaiting)),
      isOpen: tab === "guests",
      to: { tab: "guests" },
    },
    {
      name: t("Tables"),
      count: seating.tables.length,
      isOpen: tab === "tables" && view === "list",
      to: { tab: "tables", view: "list" },
    },
    { name: t("Floor plan"), isOpen: tab === "tables" && view === "plan", to: { tab: "tables", view: "plan" } },
  ] as const;
  return (
    <div className="seating-tabs no-print" role="tablist" aria-label={t("Show")}>
      {tabs.map(({ name, isOpen, to, ...rest }) => (
        <button key={name} type="button" role="tab" aria-selected={isOpen} onClick={() => onPick(to)}>
          {name} {"count" in rest && <span>{rest.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** The table in the page's address (/seating?table=9), as a guest's card links to it. */
function tableAsked(): { id: number } | null {
  const id = Number(new URLSearchParams(window.location.search).get("table"));
  return id ? { id } : null;
}

/** The guest who is picked and where they can go; on a phone's plan, while nobody is, who to pick next. */
function PickedGuest({ seating, isPlan, tab }: { seating: LoadedSeating; isPlan: boolean; tab: SeatingTab }) {
  const { selected } = seating;
  if (selected) return <SeatActionBar key={selected.key} party={selected} seating={seating} onPlan={isPlan} />;
  return isPlan && tab === "tables" ? <NextGuests seating={seating} /> : null;
}

function SeatingPlan({ seating, onEditTable }: EditTable & { seating: LoadedSeating }) {
  const canEdit = useCanEdit();
  const { selected, move } = seating;
  const [shown, setShown] = useState(tableAsked);
  const [side, setSide] = useState<HTMLElement | null>(null);
  const [shows, show] = useTablesView(shown ? { view: "plan", tab: "tables" } : undefined);
  const { tab, view } = shows;
  const isPlan = view === "plan";
  const drop = useGuestDrop(canEdit, move);
  /** Someone picked among those without a table goes on to the plan, which a phone has on another tab. */
  const pick = (party: Party) => {
    seating.pickParty(party);
    if (isPlan) show({ tab: "tables" });
  };
  const showTable = (id: number) => {
    setShown({ id });
    show({ tab: "tables", view: "plan" });
  };
  return (
    <>
      <PhoneTabs seating={seating} shows={shows} onPick={show} />
      <div className={`seating-layout show-${tab}${selected ? " has-selection" : ""}`}>
        <div className="seating-side">
          <div className="seating-side-panel" ref={setSide} />
          <UnseatedPanel seating={seating} drop={drop} canEdit={canEdit} onPick={pick} onShowTable={showTable} />
        </div>
        <div className="seating-main">
          <ViewSwitch view={view} onChoose={(chosen) => show({ view: chosen })} />
          {isPlan ? (
            <RoomPlan seating={seating} show={{ tab, shown }} side={side} onEditTable={onEditTable} />
          ) : (
            <TableCards seating={seating} drop={drop} onEditTable={onEditTable} />
          )}
        </div>
      </div>
      {canEdit && <PickedGuest seating={seating} isPlan={isPlan} tab={tab} />}
    </>
  );
}

/** The guests without a seat next to the tables, as cards or on a plan of the room. */
function SeatingBody({ seating, onEditTable }: EditTable & { seating: SeatingData }) {
  const { tables, error, reload } = seating;
  if (!tables) return <Loading variant="cards" rows={3} error={error} onRetry={reload} />;
  if (tables.length === 0) return <NoTables />;
  return <SeatingPlan seating={{ ...seating, tables }} onEditTable={onEditTable} />;
}

export function Seating() {
  const showToast = useToast();
  const seating = useSeating();
  // The table being added (record null) or edited.
  const [editing, setEditing] = useState<{ record: SeatingTable | null } | null>(null);
  return (
    <section className="page-content seating-page" aria-labelledby="seating-title">
      <Heading seating={seating} onAdd={() => setEditing({ record: null })} />
      <SeatingBody seating={seating} onEditTable={(record) => setEditing({ record })} />
      {editing && (
        <RecordEditor
          config={resource("tables")}
          record={editing.record}
          records={seating.tables ?? []}
          onClose={() => setEditing(null)}
          onSaved={(message) => {
            setEditing(null);
            showToast(message);
            seating.reload();
          }}
        />
      )}
    </section>
  );
}
