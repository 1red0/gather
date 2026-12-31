import type { SeatingTable } from "@/shared/domain/records";

import type { RoomLayout } from "../../hooks/useRoomLayout";
import { allMoving, boxOfItem, placesBeside } from "../../model/room/beside";
import { boxAround } from "../../model/room/geometry";
import { gapsAround, guideLines, middlesFor, type Line } from "../../model/room/guides";
import type { Moving } from "../../model/room/items";
import { metres } from "../../model/room/sizes";
import { PlanText } from "./PlanText";

const PlanLine = ({ className, line: { from, to } }: { className: string; line: Line }) => (
  <line className={className} x1={from.x} y1={from.y} x2={to.x} y2={to.y} vectorEffect="non-scaling-stroke" />
);

/** While something moves: what it stands in line with, and how far it is from what is beside it. */
export function PlacingLines({
  moving,
  tables,
  layout: { room, spots, resting },
  size,
}: {
  moving: Moving;
  tables: SeatingTable[];
  layout: RoomLayout;
  /** How big the numbers are, in metres. */
  size: number;
}) {
  const plan = { tables, features: resting.features, spots };
  const moved = allMoving(moving);
  const beside = placesBeside(
    moved.map(({ item }) => item),
    plan,
  );
  const lines = guideLines(
    moving.at,
    middlesFor(
      beside.map(({ at }) => at),
      room,
    ),
  );
  const gaps = gapsAround(
    boxAround(moved.map((one) => boxOfItem(one, plan))),
    beside.map((one) => boxOfItem(one, plan)),
    room,
  );
  return (
    <g className="room-placing" aria-hidden="true">
      {lines.map((line) => (
        <PlanLine key={line.from.x === line.to.x ? "down" : "across"} className="room-guide" line={line} />
      ))}
      {gaps.map((gap) => (
        <g key={`${gap.from.x}-${gap.from.y}-${gap.to.x}-${gap.to.y}`}>
          <PlanLine className="room-gap" line={gap} />
          <PlanText
            className="room-gap-size"
            x={(gap.from.x + gap.to.x) / 2}
            y={(gap.from.y + gap.to.y) / 2}
            size={size}
          >
            {metres(gap.space)}
          </PlanText>
        </g>
      ))}
    </g>
  );
}
