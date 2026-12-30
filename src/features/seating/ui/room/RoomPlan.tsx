"use client";

import { useEffect, useRef, useState } from "react";

import type { SeatingTable } from "@/shared/domain/records";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { t } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { useCanEdit } from "@/shared/ui/PlannerContext";
import { itemAt } from "@/shared/item-at";

import { useGuestDrop } from "../../hooks/useGuestDrop";
import { usePlanControls } from "../../hooks/usePlanControls";
import { isPhone, usePlanSpace } from "../../hooks/usePlanSpace";
import { useRoomChanges } from "../../hooks/useRoomChanges";
import { useRoomLayout } from "../../hooks/useRoomLayout";
import type { LoadedSeating } from "../../hooks/useSeating";
import { useSelectedItem } from "../../hooks/useSelectedItem";
import type { SeatingTab } from "../../hooks/useTablesView";
import type { ChangeRoom } from "../../hooks/useTableSpots";
import type { Moving } from "../../model/room/items";
import { planBounds } from "../../model/room/room-size";
import type { RoomPlanData } from "../../model/room/types";
import { planView, ZOOMS } from "../../model/room/view";
import { freeSeats, seatsTaken } from "../../model/seating";
import { FeatureOnPlan } from "./FeatureOnPlan";
import { FeaturePanel } from "./FeaturePanel";
import { RoomFloor } from "./RoomFloor";
import { RoomHint, RoomStatus } from "./RoomNotes";
import { RoomToolbar } from "./RoomToolbar";
import { TableOnPlan } from "./TableOnPlan";
import { TablePanel } from "./TablePanel";

interface RoomPlanProps {
  seating: LoadedSeating;
  tab: SeatingTab;
  onEditTable: (table: SeatingTable) => void;
}

/** Loads the room, then shows the plan. */
export function RoomPlan(props: RoomPlanProps) {
  const { data, setData, error, reload } = useLoaded<RoomPlanData>("/api/v1/room", t("Could not load the room plan."));
  const { loads } = props.seating;

  // Loads again with the tables, but not twice when the plan opens.
  const loadedWith = useRef(loads);
  useEffect(() => {
    if (loadedWith.current === loads) return;
    loadedWith.current = loads;
    reload();
  }, [loads, reload]);

  if (!data && error) return <ErrorMessage error={error} onRetry={reload} />;
  if (!data) return <div className="room-plan is-loading" aria-busy="true" />;
  return <OpenRoomPlan {...props} data={data} changeRoom={(change) => setData((now) => now && change(now))} />;
}

function OpenRoomPlan({
  seating,
  tab,
  onEditTable,
  data,
  changeRoom,
}: RoomPlanProps & { data: RoomPlanData; changeRoom: ChangeRoom }) {
  const { tables, guests, selected: party } = seating;
  const canEdit = useCanEdit();
  const plan = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const panel = useRef<HTMLElement>(null);
  const [moving, setMoving] = useState<Moving | null>(null);
  const [zoom, setZoom] = useState(0);
  const space = usePlanSpace(canvas);
  const layout = useRoomLayout(data, tables, moving);
  const { room, positions, features } = layout;
  const view = planView(planBounds(tables, positions, features, room), room, itemAt(ZOOMS, zoom), space);
  const changes = useRoomChanges(seating, data, layout, changeRoom);
  const selection = useSelectedItem(svg, panel, tab);
  const { selected } = selection;
  const { controls, handlers } = usePlanControls(svg, canEdit, selection, {
    tables,
    features: data.features,
    room,
    moving,
    onMoving: setMoving,
    onMoved: changes.move,
  });
  const drop = useGuestDrop(canEdit, seating.move);

  // On a phone the plan comes into view when it opens.
  useEffect(() => {
    if (isPhone()) plan.current?.scrollIntoView({ block: "start" });
  }, []);

  const frame = { left: selection.panelLeft, panelRef: panel, onClose: selection.clear };
  const table = selected?.type === "table" && tables.find(({ id }) => id === selected.id);
  const feature = selected?.type === "feature" && data.features.find(({ id }) => id === selected.id);
  return (
    <div className="room-plan" ref={plan}>
      <RoomToolbar
        canEdit={canEdit}
        room={room}
        hasTables={tables.length > 0}
        changes={changes}
        onAdded={({ id }) => selection.select({ type: "feature", id })}
        zoom={zoom}
        onZoom={setZoom}
      />
      <RoomStatus layout={layout} sizeIsSaved={data.saved} canEdit={canEdit} />
      <div className="room-stage">
        <div className="room-canvas" ref={canvas}>
          <svg
            ref={svg}
            className={`room-svg${canEdit ? " is-editable" : ""}`}
            viewBox={view.viewBox}
            {...view.pixels}
            role="group"
            aria-label={t("Room plan")}
            {...handlers}
          >
            <RoomFloor room={room} view={view} />
            {features.map((item) => (
              <FeatureOnPlan
                key={item.id}
                feature={item}
                outside={layout.outside.has(item.id)}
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
                isClash={layout.clashes.has(item.id)}
                canSeat={party !== null && party.tableId !== item.id && freeSeats(guests, item) >= party.seats}
                view={view}
                controls={controls}
                drop={drop}
              />
            ))}
          </svg>
        </div>
        {table && (
          <TablePanel
            table={table}
            seating={seating}
            canEdit={canEdit}
            changes={changes}
            onEdit={onEditTable}
            frame={frame}
          />
        )}
        {feature && (
          <FeaturePanel
            key={`${feature.id}-${seating.loads}`}
            feature={feature}
            room={room}
            canEdit={canEdit}
            onSave={(some) => changes.updateFeature(feature, some)}
            onDelete={() => changes.removeFeature(feature, selection.clear)}
            frame={frame}
          />
        )}
      </div>
      {!selected && <RoomHint canEdit={canEdit} />}
    </div>
  );
}
