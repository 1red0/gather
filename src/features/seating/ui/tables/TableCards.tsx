import { useEffect, useRef, useState } from "react";

import { EmptyArt } from "@/shared/appearance/Look";
import type { SeatingTable } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { useCanEdit } from "@/shared/ui/PlannerContext";

import type { GuestDrop } from "../../hooks/useGuestDrop";
import type { LoadedSeating } from "../../hooks/useSeating";
import { TableCard } from "./TableCard";

/** The first steps, for a couple who has the room before the guests. */
function NoTables({ onDraw, onAddSeveral }: { onDraw: () => void; onAddSeveral: () => void }) {
  const canEdit = useCanEdit();
  return (
    <div className="empty-state list-frame">
      <EmptyArt />
      <h2>{t("No tables yet")}</h2>
      {canEdit && (
        <>
          <p>{t("Start with the room, as the venue drew it, or with the tables. Then seat your guests here.")}</p>
          <div className="empty-actions">
            <button className="button button-secondary" type="button" onClick={onDraw}>
              {t("Draw the room")}
            </button>
            <button className="button button-primary" type="button" onClick={onAddSeveral}>
              {t("Add several tables")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** Every table as a card. One that was just added comes into view. */
export function TableCards({
  seating,
  drop,
  shown,
  onEditTable,
  ...firstSteps
}: {
  seating: LoadedSeating;
  drop: GuestDrop;
  shown: { id: number } | null;
  onEditTable: (table: SeatingTable) => void;
  onDraw: () => void;
  onAddSeveral: () => void;
}) {
  const canEdit = useCanEdit();
  const grid = useRef<HTMLDivElement>(null);
  // On a phone the cards are closed until tapped.
  const [open, setOpen] = useState<number[]>([]);
  const toggle = (id: number) =>
    setOpen((current) => (current.includes(id) ? current.filter((other) => other !== id) : [...current, id]));
  useEffect(() => {
    if (shown) grid.current?.querySelector(`[data-table="${shown.id}"]`)?.scrollIntoView({ block: "center" });
  }, [shown]);
  if (seating.tables.length === 0) return <NoTables {...firstSteps} />;
  return (
    <div className="table-grid" ref={grid}>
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
