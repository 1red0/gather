import { useId, type RefObject } from "react";

import { doorZones } from "../../../model/arranging/floor";
import type { Layout } from "../../../model/arranging/layouts";
import { featureName } from "../../../model/room/features";
import { isLocked } from "../../../model/room/items";
import { featureLabel, tableDrawing } from "../../../model/room/labels";
import type { PlanFeature, Room } from "../../../model/room/types";
import { tableNumber } from "../../../model/seating";
import { t } from "@/shared/i18n";
import { DrawnTable, LockBadge } from "../DrawnTable";
import { DrawnFeature } from "../FeatureOnPlan";
import { classes } from "../ItemOnPlan";
import { PlanText } from "../PlanText";

/** Kept around the walls, in metres, so their line is whole. */
const MARGIN = 0.15;
/** The least a table's number measures on screen, in pixels. */
const LABEL_PX = 11;

/** The free place at each door, inside the room. */
function DoorZones({ room, features, textSize }: { room: Room; features: PlanFeature[]; textSize: number | null }) {
  const clip = useId();
  return (
    <g clipPath={`url(#${clip})`}>
      <clipPath id={clip}>
        <rect width={room.width} height={room.length} />
      </clipPath>
      {doorZones(features).map(({ id, x, y, width, length, rotation }) => (
        <rect
          key={id}
          className="arrange-free"
          x={x - width / 2}
          y={y - length / 2}
          width={width}
          height={length}
          transform={`rotate(${rotation} ${x} ${y})`}
        />
      ))}
      {textSize !== null &&
        doorZones(features).map(({ id, x, y }) => {
          // Halfway from the door into the room.
          const inside = { x: room.width / 2 - x, y: room.length / 2 - y };
          const isAcross = Math.abs(inside.x) / room.width > Math.abs(inside.y) / room.length;
          const at = isAcross ? { x: x + Math.sign(inside.x) * 0.95, y } : { x, y: y + Math.sign(inside.y) * 0.95 };
          return (
            <PlanText key={id} className="arrange-free-label" {...at} size={textSize}>
              {t("free")}
            </PlanText>
          );
        })}
    </g>
  );
}

/** The room as it would be with this layout. Only to look at: nothing in it can be moved. */
export function LayoutPreview({
  layout: { tables, positions, moving },
  room,
  features,
  width,
  isSmall = false,
  svg,
}: {
  layout: Layout;
  room: Room;
  features: PlanFeature[];
  /** How wide it is on the screen, in pixels. */
  width: number;
  /** A small one has no texts. */
  isSmall?: boolean;
  /** For what zooms it. */
  svg?: RefObject<SVGSVGElement | null>;
}) {
  const pxPerMetre = width / (room.width + MARGIN * 2);
  const minLabel = LABEL_PX / pxPerMetre;
  return (
    <svg
      ref={svg}
      className={classes({ "arrange-room": true, "is-small": isSmall })}
      viewBox={`${-MARGIN} ${-MARGIN} ${room.width + MARGIN * 2} ${room.length + MARGIN * 2}`}
      aria-hidden="true"
    >
      <rect className="room-floor" width={room.width} height={room.length} />
      <DoorZones room={room} features={features} textSize={isSmall ? null : minLabel} />
      <rect className="room-walls" width={room.width} height={room.length} vectorEffect="non-scaling-stroke" />
      {features.map((feature) => (
        <g
          key={feature.id}
          className={`room-feature kind-${feature.kind}`}
          transform={`translate(${feature.x} ${feature.y})`}
        >
          <DrawnFeature
            feature={feature}
            label={isSmall ? null : featureLabel(feature, featureName(feature), minLabel)}
          />
        </g>
      ))}
      {tables.map((table) => {
        const at = positions.get(table.id);
        const number = String(tableNumber(table));
        const drawing = tableDrawing(table, { number, count: "" }, { pxPerMetre, minLabel: isSmall ? 0 : minLabel });
        return (
          at && (
            <g
              key={table.id}
              className={classes({
                "room-table": true,
                [`type-${table.table_type}`]: true,
                "is-moving": moving.has(table.id),
              })}
              transform={`translate(${at.x} ${at.y})`}
            >
              <DrawnTable
                drawing={{ ...drawing, showsCount: false }}
                rotation={table.plan_rotation}
                taken={table.capacity}
                number={isSmall ? "" : number}
                count=""
              />
              {!isSmall && isLocked(table) && (
                <LockBadge drawing={drawing} rotation={table.plan_rotation} size={minLabel} />
              )}
            </g>
          )
        );
      })}
    </svg>
  );
}
