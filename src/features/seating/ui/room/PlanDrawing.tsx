import type { RefObject } from "react";

import type { SeatingTable } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

import { useGuestDrop } from "../../hooks/useGuestDrop";
import type { usePlanControls } from "../../hooks/usePlanControls";
import type { RoomLayout } from "../../hooks/useRoomLayout";
import type { LoadedSeating } from "../../hooks/useSeating";
import { itemKey, type Item, type Moving } from "../../model/room/items";
import { problemTexts } from "../../model/room/spoken";
import type { Point } from "../../model/room/types";
import type { PlanView } from "../../model/room/view";
import { tableHalfExtent } from "../../model/room/table-size";
import { wouldFit } from "../../model/picked-parties";
import { freeSeats, seatsTaken, tableNumber } from "../../model/seating";
import { LiftedNumber } from "./DrawnTable";
import { FeatureOnPlan } from "./FeatureOnPlan";
import { RaisedItem } from "./ItemOnPlan";
import { PlacingLines } from "./PlacingLines";
import { RoomFloor } from "./RoomFloor";
import { KEYS_HINT } from "./RoomNotes";
import { TableOnPlan } from "./TableOnPlan";

/** Where something on the plan is now; undefined once it is gone. */
const placeOf = ({ type, id }: Item, { positions, features }: RoomLayout): Point | undefined =>
  type === "table" ? positions.get(id) : features.find((feature) => feature.id === id);

/** The number of the table under a finger, over it. */
function LiftedTable({ moving, tables, view }: { moving: Moving | null; tables: SeatingTable[]; view: PlanView }) {
  const table = moving?.byFinger && moving.type === "table" && tables.find(({ id }) => id === moving.id);
  if (!table) return null;
  return (
    <LiftedNumber
      at={moving.at}
      above={tableHalfExtent(table).y}
      number={String(tableNumber(table))}
      pixel={1 / view.pxPerMetre}
    />
  );
}

/** The room seen from above, with everything in it. */
export function PlanDrawing({
  svg,
  seating,
  layout,
  view,
  canEdit,
  controls,
  handlers,
  box,
}: {
  svg: RefObject<SVGSVGElement | null>;
  seating: LoadedSeating;
  layout: RoomLayout;
  view: PlanView;
  canEdit: boolean;
} & Pick<ReturnType<typeof usePlanControls>, "controls" | "handlers" | "box">) {
  const { tables, guests, picked } = seating;
  const { room, positions, features, problems } = layout;
  const drop = useGuestDrop(canEdit, seating.move);
  const wrongWith = (item: Item) => (canEdit ? problemTexts(item, problems, { tables, features }) : []);
  const raised = controls.moving ?? controls.selected;
  const raisedAt = raised && placeOf(raised, layout);
  return (
    <svg
      ref={svg}
      className={`room-svg${canEdit ? " is-editable" : ""}`}
      viewBox={view.viewBox}
      {...view.pixels}
      role="group"
      aria-label={t("Room plan")}
      aria-describedby={KEYS_HINT}
      tabIndex={-1}
      {...handlers}
    >
      <RoomFloor room={room} view={view} />
      {features.map((item) => (
        <FeatureOnPlan
          key={item.id}
          feature={item}
          problems={wrongWith({ type: "feature", id: item.id })}
          minLabel={view.minLabel}
          controls={controls}
        />
      ))}
      {tables.map((item) => (
        <TableOnPlan
          key={item.id}
          table={item}
          at={positions.get(item.id) ?? { x: 0, y: 0 }}
          spot={layout.spots.get(item.id)}
          taken={seatsTaken(guests, item.id)}
          problems={wrongWith({ type: "table", id: item.id })}
          canSeat={picked !== null && wouldFit(picked.parties, item.id, freeSeats(guests, item))}
          view={view}
          controls={controls}
          drop={drop}
        />
      ))}
      {raised && raisedAt && (
        <RaisedItem
          item={{ type: raised.type, id: raised.id }}
          at={{ x: raisedAt.x, y: raisedAt.y }}
          controls={controls}
          {...(raised.type === "table" && { dropProps: drop.dropProps(itemKey(raised), raised.id) })}
        />
      )}
      {controls.moving && (
        <PlacingLines moving={controls.moving} tables={tables} layout={layout} size={view.minLabel * 1.1} />
      )}
      {box && (
        <rect
          className="room-pick-box"
          x={box.left}
          y={box.top}
          width={box.right - box.left}
          height={box.bottom - box.top}
          vectorEffect="non-scaling-stroke"
        />
      )}
      <LiftedTable moving={controls.moving} tables={tables} view={view} />
    </svg>
  );
}
