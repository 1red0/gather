import type { SeatingTable } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

import type { GuestDrop } from "../../hooks/useGuestDrop";
import type { Spot } from "../../model/room/arrange";
import { tableDrawing, type TableDrawing } from "../../model/room/labels";
import { tableFootprint } from "../../model/room/overlaps";
import { placeText, turnText } from "../../model/room/spoken";
import type { Point } from "../../model/room/types";
import type { PlanView } from "../../model/room/view";
import { tableNumber, tableTitle } from "../../model/seating";
import { classes, ItemOnPlan, type PlanControls } from "./ItemOnPlan";
import { PlanText, TEXT_UNIT } from "./PlanText";

function TableTop({ drawing: { shape, width, depth } }: { drawing: TableDrawing }) {
  if (shape === "round") return <circle className="room-tabletop" r={width / 2} vectorEffect="non-scaling-stroke" />;
  return (
    <rect
      className="room-tabletop"
      x={-width / 2}
      y={-depth / 2}
      width={width}
      height={depth}
      rx={0.08}
      vectorEffect="non-scaling-stroke"
    />
  );
}

interface TextsProps {
  drawing: TableDrawing;
  number: string;
  count: string;
}

/** The seats go under the number. */
const RoundTexts = ({ drawing: { textSize, showsCount }, number, count }: TextsProps) => (
  <>
    <PlanText className="room-table-number" y={showsCount ? -textSize * 0.32 : 0} size={textSize}>
      {number}
    </PlanText>
    {showsCount && (
      <PlanText className="room-table-count" y={textSize * 0.5} size={textSize * 0.62}>
        {count}
      </PlanText>
    )}
  </>
);

/** The seats go beside the number. */
const LongTexts = ({ drawing: { textSize, showsCount }, number, count }: TextsProps) => (
  <PlanText className="room-table-label" size={textSize}>
    <tspan className="room-table-number">{number}</tspan>
    {showsCount && (
      <tspan className="room-table-count" fontSize={textSize * 0.75 * TEXT_UNIT} dx={textSize * 0.4 * TEXT_UNIT}>
        {count}
      </tspan>
    )}
  </PlanText>
);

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
  const Texts = drawing.shape === "round" ? RoundTexts : LongTexts;
  return (
    <ItemOnPlan
      item={{ type: "table", id }}
      at={at}
      className={classes({
        "room-table": true,
        [`type-${table.table_type}`]: true,
        "is-unplaced": !spot?.placed,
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
        ...problems,
      ].join(", ")}
      shape={tableFootprint({ table, at })}
      alertSize={problems.length ? view.minLabel : null}
      title={`${tableTitle(table)} · ${texts.count}`}
      controls={controls}
      dropProps={drop.dropProps(place, id)}
    >
      <g transform={`rotate(${table.plan_rotation ?? 0})`}>
        {drawing.chairs.map((chair, index) => (
          <circle
            key={index}
            className={`room-chair${index < taken ? " is-taken" : ""}`}
            cx={chair.x}
            cy={chair.y}
            r={0.21}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <TableTop drawing={drawing} />
      </g>
      <Texts drawing={drawing} {...texts} />
    </ItemOnPlan>
  );
}
