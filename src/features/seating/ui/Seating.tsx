"use client";

import { useState } from "react";

import { resource } from "@/features/records/model/resources";
import { RecordEditor } from "@/features/records/ui/RecordEditor";
import { listAll } from "@/shared/client/api";
import { compareTables } from "@/shared/domain/enums";
import type { SeatingTable } from "@/shared/domain/records";
import { Loading } from "@/shared/ui/Loading";
import { useCanEdit } from "@/shared/ui/PlannerContext";
import { useToast } from "@/shared/ui/Toast";

import { useGuestDrop } from "../hooks/useGuestDrop";
import { useSeating, type LoadedSeating, type SeatingData } from "../hooks/useSeating";
import { useSeatingView, type SeatingView } from "../hooks/useSeatingView";
import { comingTo } from "../model/picked-parties";
import type { Party } from "../model/seating";
import { RoomPlan } from "./room/RoomPlan";
import { SeatingHeading } from "./SeatingHeading";
import { PhoneTabs, ViewSwitch } from "./SeatingSwitches";
import { AddTablesDialog } from "./tables/AddTablesDialog";
import { NextGuests } from "./tables/NextGuests";
import { SeatActionBar } from "./tables/SeatActionBar";
import { TableCards } from "./tables/TableCards";
import { UnseatedPanel } from "./tables/UnseatedPanel";

/** The guests who are picked and where they can go; on a phone's plan, while nobody is, who to pick next. */
function PickedGuests({ seating, looks }: { seating: LoadedSeating; looks: SeatingView }) {
  const { picked } = seating;
  const isPlan = looks.view === "plan";
  if (!picked) return isPlan && looks.tab === "tables" ? <NextGuests seating={seating} /> : null;
  /** On a phone the others without a table are behind the plan. */
  const toOthers = () => {
    if (isPlan && comingTo(picked.parties, null).length === 0) looks.pick({ tab: "guests" });
  };
  return <SeatActionBar key={picked.since} picked={picked} seating={seating} shows={looks} onSeveral={toOthers} />;
}

/** The table being added (record null) or edited, or many being added. */
type Editing = { record: SeatingTable | null } | "several" | null;

interface SetEditing {
  onEdit: (editing: Editing) => void;
}

/** The guests without a seat next to the tables, as cards or on a plan of the room. */
function SeatingPlan({ seating, looks, onEdit }: SetEditing & { seating: LoadedSeating; looks: SeatingView }) {
  const canEdit = useCanEdit();
  const { picked, move } = seating;
  const [side, setSide] = useState<HTMLElement | null>(null);
  const { tab, view, shown } = looks;
  const isPlan = view === "plan";
  const drop = useGuestDrop(canEdit, move);
  const onEditTable = (record: SeatingTable) => onEdit({ record });
  /** Someone picked among those without a table goes on to the plan, which a phone has on another tab. */
  const pick = (party: Party, isAdding: boolean) => {
    seating.pickParty(party, isAdding);
    if (isPlan && !isAdding && picked?.picking !== "several") looks.toTables();
  };
  return (
    <>
      <PhoneTabs seating={seating} shows={looks} onPick={looks.pick} />
      <div className={`seating-layout show-${tab}${picked ? " has-selection" : ""}`}>
        <div className="seating-side">
          <div className="seating-side-panel" ref={setSide} />
          <UnseatedPanel
            seating={seating}
            drop={drop}
            canEdit={canEdit}
            onPick={pick}
            onShowTable={(id) => looks.showTable(id, { view: "plan" })}
          />
        </div>
        <div className="seating-main">
          <ViewSwitch view={view} onChoose={(chosen) => looks.pick({ view: chosen })} />
          {isPlan ? (
            <RoomPlan seating={seating} show={{ tab, shown }} side={side} onEditTable={onEditTable} />
          ) : (
            <TableCards
              seating={seating}
              drop={drop}
              shown={shown}
              onEditTable={onEditTable}
              onDraw={() => looks.pick({ tab: "tables", view: "plan" })}
              onAddSeveral={() => onEdit("several")}
            />
          )}
        </div>
      </div>
      {canEdit && <PickedGuests seating={seating} looks={looks} />}
    </>
  );
}

/** The form for one table: a new one (record null) or one to change. A new one is shown at once where it stands. */
function TableEditor({
  record,
  seating: { tables, setTables, reload },
  onShow,
  onClose,
}: {
  record: SeatingTable | null;
  seating: SeatingData;
  onShow: (id: number) => void;
  onClose: () => void;
}) {
  const showToast = useToast();
  const showAdded = async (id: number) => {
    const all = await listAll("tables");
    setTables(() => all.sort(compareTables));
    onShow(id);
  };
  return (
    <RecordEditor
      config={resource("tables")}
      record={record}
      records={tables ?? []}
      onClose={onClose}
      onSaved={(message, isError, added) => {
        onClose();
        showToast(message, isError);
        reload();
        return added && showAdded(added.id);
      }}
    />
  );
}

/** Once the tables are here: them, the guests without a seat, and the form that is open. */
function OpenSeating({ seating, editing, onEdit }: SetEditing & { seating: LoadedSeating; editing: Editing }) {
  const looks = useSeatingView(seating.guests.length > 0);
  const close = () => onEdit(null);
  return (
    <>
      <SeatingPlan seating={seating} looks={looks} onEdit={onEdit} />
      {editing === "several" && (
        <AddTablesDialog
          onClose={close}
          onAdded={(message, changeId) => {
            close();
            looks.toTables();
            seating.reload();
            seating.steps.say(message, changeId);
          }}
        />
      )}
      {editing !== null && editing !== "several" && (
        <TableEditor record={editing.record} seating={seating} onShow={looks.showTable} onClose={close} />
      )}
    </>
  );
}

export function Seating() {
  const seating = useSeating();
  const { tables, error, reload } = seating;
  const [editing, setEditing] = useState<Editing>(null);
  return (
    <section className="page-content seating-page" aria-labelledby="seating-title">
      <SeatingHeading
        seating={seating}
        onAdd={() => setEditing({ record: null })}
        onAddSeveral={() => setEditing("several")}
      />
      {tables ? (
        <OpenSeating seating={{ ...seating, tables }} editing={editing} onEdit={setEditing} />
      ) : (
        <Loading variant="cards" rows={3} error={error} onRetry={reload} />
      )}
    </section>
  );
}
