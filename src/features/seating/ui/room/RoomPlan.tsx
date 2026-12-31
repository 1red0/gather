"use client";

import { useEffect, useRef, useState } from "react";

import type { SeatingTable } from "@/shared/domain/records";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { t } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { useCanEdit } from "@/shared/ui/PlannerContext";

import { createPortal } from "react-dom";

import { useCopies } from "../../hooks/useCopies";
import { useGroup } from "../../hooks/useGroup";
import { useFullScreen } from "../../hooks/useFullScreen";
import { usePlanControls } from "../../hooks/usePlanControls";
import { usePhoneView } from "../../hooks/usePhoneView";
import { usePlanLook } from "../../hooks/usePlanLook";
import { isPhone } from "../../hooks/usePlanSpace";
import { useRoomChanges } from "../../hooks/useRoomChanges";
import { seatByTap } from "../../hooks/seat-by-tap";
import { useUndoKeys } from "../../hooks/useUndoKeys";
import type { LoadedSeating } from "../../hooks/useSeating";
import { useSelectedItem, type ShownOnPlan } from "../../hooks/useSelectedItem";
import type { ChangeRoom } from "../../hooks/useTableSpots";
import type { Moving } from "../../model/room/items";
import { placeText, problemTexts } from "../../model/room/spoken";
import type { PlanFeature, RoomPlanData } from "../../model/room/types";
import { ArrangeDialog, type ArrangeProps } from "./arrange/ArrangeDialog";
import { ArrangeOnPlan } from "./arrange/ArrangeOnPlan";
import { classes } from "./ItemOnPlan";
import { PlanDrawing } from "./PlanDrawing";
import { RoomHint, RoomStatus, RoomVoice } from "./RoomNotes";
import { RoomProblems } from "./RoomProblems";
import { RoomToolbar } from "./RoomToolbar";
import { SelectedPanel } from "./SelectedPanel";

type DropFirst<T extends unknown[]> = T extends [unknown, ...infer Rest] ? Rest : never;

interface RoomPlanProps {
  seating: LoadedSeating;
  show: ShownOnPlan;
  /** Where a computer shows the panel of what is selected: over the list of guests, not over the plan. */
  side: HTMLElement | null;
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

/** On a phone the plan itself shows the layouts to choose from; a computer has a window. */
const Arranging = ({ onPlan, ...arranging }: ArrangeProps & { onPlan: boolean }) =>
  onPlan ? <ArrangeOnPlan {...arranging} /> : <ArrangeDialog {...arranging} />;

/** What a screen reader says while the keyboard moves something. */
const spokenMove = (moving: Moving | null, ...where: DropFirst<Parameters<typeof problemTexts>>): string =>
  moving ? [placeText(moving.at), ...problemTexts(moving, ...where)].join(", ") : "";

function OpenRoomPlan({
  seating,
  show,
  side,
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
  const { isFull, toggleFull } = useFullScreen(isArranging && isPhone());
  const { zooming, space, layout, view } = usePlanLook(svg, canvas, { tables, data, moving, isFull });
  const { room, positions, spots, resting } = layout;
  const changes = useRoomChanges(seating, data, layout, changeRoom);
  const selection = useSelectedItem(svg, panel, show);
  const group = useGroup(tables, layout, selection, moving);
  const named = { tables, features: data.features };

  /** The plan takes the keyboard back from the panel of what was removed. */
  const remove = (feature: PlanFeature) =>
    changes.removeFeature(feature, () => {
      selection.clear();
      svg.current?.focus({ preventScroll: true });
    });
  const { controls, handlers, box, isMovingByKeys } = usePlanControls(
    { svg, canvas },
    canEdit,
    seatByTap(seating, selection),
    {
      ...named,
      room,
      positions,
      spots,
      group,
      moving,
      onMoving: setMoving,
      onMoved: changes.move,
      onRemove: ({ id }) => {
        const feature = data.features.find((one) => one.id === id);
        if (feature) remove(feature);
      },
    },
  );

  useUndoKeys(canEdit, moving, changes);
  const copy = useCopies(canEdit, moving, selection, changes);
  usePhoneView(plan, canvas, show, seating.selected);

  const saying = spokenMove(isMovingByKeys ? moving : null, layout.problems, named);
  // Hidden, not gone, while a phone shows the layouts in its place: it keeps its zoom and its listeners.
  const isCovered = isArranging && space.phone;
  const isBeside = !space.phone && !isFull;
  const details = (
    <SelectedPanel
      selected={selection.selected}
      group={group}
      seating={seating}
      features={data.features}
      spots={spots}
      room={room}
      canEdit={canEdit}
      changes={changes}
      onEditTable={onEditTable}
      onRemove={remove}
      onCopy={copy}
      frame={{ panelRef: panel, onClose: selection.clear }}
    />
  );
  return (
    <>
      {isArranging && (
        <Arranging
          onPlan={space.phone}
          seating={seating}
          layout={layout}
          selected={selection.selected}
          changes={changes}
          onClose={() => setIsArranging(false)}
        />
      )}
      <div className={classes({ "room-plan": true, "is-full": isFull })} ref={plan} hidden={isCovered}>
        <RoomToolbar
          canEdit={canEdit}
          room={room}
          hasTables={tables.length > 0}
          onArrange={() => setIsArranging(true)}
          changes={changes}
          group={group}
          onAdded={({ id }) => selection.open({ type: "feature", id })}
          isFull={isFull}
          toggleFull={toggleFull}
          {...zooming}
        />
        <div className="room-stage">
          <div className={classes({ "room-canvas": true, "is-zoomed": zooming.zoom > 1 })} ref={canvas}>
            <PlanDrawing
              svg={svg}
              seating={seating}
              layout={layout}
              view={view}
              canEdit={canEdit}
              controls={controls}
              handlers={handlers}
              box={box}
            />
          </div>
          {side && isBeside ? createPortal(details, side) : details}
        </div>
        <RoomStatus layout={layout} sizeIsSaved={data.saved} canEdit={canEdit} />
        {canEdit && <RoomProblems {...resting} named={named} onShow={selection.open} />}
        <RoomHint canEdit={canEdit} isQuiet={group.hasPanel} />
        <RoomVoice canEdit={canEdit} saying={saying} />
      </div>
    </>
  );
}
