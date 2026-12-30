"use client";

import { useEffect, useRef, useState } from "react";

import type { SeatingTable } from "@/shared/domain/records";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { t } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { useCanEdit } from "@/shared/ui/PlannerContext";

import { usePlanControls } from "../../hooks/usePlanControls";
import { isPhone, usePlanSpace } from "../../hooks/usePlanSpace";
import { usePlanZoom } from "../../hooks/usePlanZoom";
import { useRoomChanges } from "../../hooks/useRoomChanges";
import { useRoomLayout } from "../../hooks/useRoomLayout";
import type { LoadedSeating } from "../../hooks/useSeating";
import { useSelectedItem } from "../../hooks/useSelectedItem";
import type { SeatingTab } from "../../hooks/useTablesView";
import type { ChangeRoom } from "../../hooks/useTableSpots";
import type { Moving } from "../../model/room/items";
import { planBounds } from "../../model/room/room-size";
import { placeText, problemTexts } from "../../model/room/spoken";
import type { PlanFeature, RoomPlanData } from "../../model/room/types";
import { planView } from "../../model/room/view";
import { ArrangeDialog } from "./arrange/ArrangeDialog";
import { ArrangeOnPlan } from "./arrange/ArrangeOnPlan";
import { PlanDrawing } from "./PlanDrawing";
import { RoomHint, RoomStatus, RoomVoice } from "./RoomNotes";
import { RoomProblems } from "./RoomProblems";
import { RoomToolbar } from "./RoomToolbar";
import { SelectedPanel } from "./SelectedPanel";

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
  const { tables } = seating;
  const canEdit = useCanEdit();
  const plan = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const panel = useRef<HTMLElement>(null);
  const [isArranging, setIsArranging] = useState(false);
  const [moving, setMoving] = useState<Moving | null>(null);
  const zooming = usePlanZoom(svg, canvas);
  const space = usePlanSpace(canvas);
  const layout = useRoomLayout(data, tables, moving);
  const { room, positions, spots, resting } = layout;
  // The edges stay where they are while something moves.
  const view = planView(planBounds(tables, spots, resting.features, room), room, zooming.zoom, space);
  const changes = useRoomChanges(seating, data, layout, changeRoom);
  const selection = useSelectedItem(svg, panel, tab);
  const named = { tables, features: data.features };

  /** The plan takes the keyboard back from the panel of what was removed. */
  const remove = (feature: PlanFeature) =>
    changes.removeFeature(feature, () => {
      selection.clear();
      svg.current?.focus({ preventScroll: true });
    });
  const { controls, handlers, isMovingByKeys } = usePlanControls(svg, canEdit, selection, {
    ...named,
    room,
    positions,
    moving,
    onMoving: setMoving,
    onMoved: changes.move,
    onRemove: ({ id }) => {
      const feature = data.features.find((one) => one.id === id);
      if (feature) remove(feature);
    },
  });

  // On a phone the plan comes into view when it opens.
  useEffect(() => {
    if (isPhone()) plan.current?.scrollIntoView({ block: "start" });
  }, []);

  const saying =
    moving && isMovingByKeys ? [placeText(moving.at), ...problemTexts(moving, layout.problems, named)].join(", ") : "";
  const arranging = isArranging && {
    seating,
    layout,
    selected: selection.selected,
    changes,
    onClose: () => setIsArranging(false),
  };
  // Hidden, not gone, while a phone shows the layouts in its place: it keeps its zoom and its listeners.
  const isCovered = isArranging && space.phone;
  return (
    <>
      {arranging && (space.phone ? <ArrangeOnPlan {...arranging} /> : <ArrangeDialog {...arranging} />)}
      <div className="room-plan" ref={plan} hidden={isCovered}>
        <RoomToolbar
          canEdit={canEdit}
          room={room}
          hasTables={tables.length > 0}
          onArrange={() => setIsArranging(true)}
          changes={changes}
          onAdded={({ id }) => selection.open({ type: "feature", id })}
          {...zooming}
        />
        <RoomStatus layout={layout} sizeIsSaved={data.saved} canEdit={canEdit} />
        <div className="room-stage">
          <div className="room-canvas" ref={canvas}>
            <PlanDrawing
              svg={svg}
              seating={seating}
              layout={layout}
              view={view}
              canEdit={canEdit}
              controls={controls}
              handlers={handlers}
            />
          </div>
          <SelectedPanel
            selected={selection.selected}
            seating={seating}
            features={data.features}
            spots={spots}
            room={room}
            canEdit={canEdit}
            changes={changes}
            onEditTable={onEditTable}
            onRemove={remove}
            frame={{ left: selection.panelLeft, panelRef: panel, onClose: selection.clear }}
          />
        </div>
        {canEdit && <RoomProblems {...resting} named={named} onShow={selection.open} />}
        {!selection.selected && <RoomHint canEdit={canEdit} />}
        <RoomVoice canEdit={canEdit} saying={saying} />
      </div>
    </>
  );
}
