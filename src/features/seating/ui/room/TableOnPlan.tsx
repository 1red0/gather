import type { SeatingTable } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

import type { GuestDrop } from "../../hooks/useGuestDrop";
import type { Spot } from "../../model/room/arrange";
import { isLocked } from "../../model/room/items";
import { tableDrawing } from "../../model/room/labels";
import { tableFootprint } from "../../model/room/overlaps";
import { placeText, turnText } from "../../model/room/spoken";
import type { Point } from "../../model/room/types";
import type { PlanView } from "../../model/room/view";
import { tableNumber, tableTitle } from "../../model/seating";
import { DrawnTable, LockBadge } from "./DrawnTable";
import { classes, ItemOnPlan, type PlanControls } from "./ItemOnPlan";

/** A table on the plan with its chairs, the taken ones filled, its number and its seats. */
export function TableOnPlan({
  table,
  at,
  spot,
  taken,
  problems,
  canSeat,
  view,
  controls,
  drop,
}: {
  table: SeatingTable;
  at: Point;
  spot: Spot | undefined;
  taken: number;
  /** What is wrong with it, in words. */
  problems: string[];
  /** Whether the selected guests fit here. */
  canSeat: boolean;
  view: PlanView;
  controls: PlanControls;
  drop: GuestDrop;
}) {
  const { id, capacity } = table;
  const place = `table-${id}`;
  const texts = { number: String(tableNumber(table)), count: `${taken}/${capacity}` };
  const drawing = tableDrawing(table, texts, view);
  return (
    <ItemOnPlan
      item={{ type: "table", id }}
      at={at}
      className={classes({
        "room-table": true,
        [`type-${table.table_type}`]: true,
        "is-unplaced": !spot?.placed,
        "is-locked": isLocked(table),
        "is-clash": problems.length > 0,
        "is-over": taken > capacity,
        "is-full": taken >= capacity,
        "is-drop-target": drop.over === place,
        "can-seat": canSeat,
      })}
      label={[
        tableTitle(table),
        t("{taken} of {capacity} seats taken", { taken, capacity }),
        ...(drawing.shape === "long" ? [t("long"), ...turnText(table.plan_rotation)] : []),
        placeText(at),
        ...(spot?.placed ? [] : [t("not placed yet")]),
        ...(isLocked(table) ? [t("locked")] : []),
        ...problems,
      ].join(", ")}
      shape={tableFootprint({ table, at })}
      alertSize={problems.length ? view.minLabel : null}
      title={`${tableTitle(table)} · ${texts.count}`}
      controls={controls}
      dropProps={drop.dropProps(place, id)}
    >
      <DrawnTable drawing={drawing} rotation={table.plan_rotation} taken={taken} {...texts} />
      {isLocked(table) && <LockBadge drawing={drawing} rotation={table.plan_rotation} size={view.minLabel} />}
    </ItemOnPlan>
  );
}
