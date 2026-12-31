import type { TableDrawing } from "../../model/room/labels";
import { placePoint } from "../../model/room/geometry";
import type { Point } from "../../model/room/types";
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

/** A table as it looks from above, about its centre: the chairs, the first ones filled, its top and its texts. */
export function DrawnTable({
  rotation,
  taken,
  ...texts
}: TextsProps & {
  /** Degrees clockwise; the texts stay upright. */
  rotation: number | null;
  taken: number;
}) {
  const { drawing } = texts;
  const Texts = drawing.shape === "round" ? RoundTexts : LongTexts;
  return (
    <>
      <g transform={`rotate(${rotation ?? 0})`}>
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
      <Texts {...texts} />
    </>
  );
}

/** Over the finger that drags a table, which hides it: its number, as big on every zoom. */
export function LiftedNumber({
  at,
  above,
  number,
  pixel,
}: {
  at: Point;
  above: number;
  number: string;
  pixel: number;
}) {
  return (
    <g className="room-lifted" transform={`translate(${at.x} ${at.y - above - 34 * pixel})`} aria-hidden="true">
      <circle r={22 * pixel} />
      <PlanText className="room-lifted-number" size={20 * pixel}>
        {number}
      </PlanText>
    </g>
  );
}

/** Marks a table that stays where it is: on its edge, up and to the left, opposite the "!". */
export function LockBadge({
  drawing: { shape, width, depth },
  rotation,
  size,
}: {
  drawing: TableDrawing;
  rotation: number | null;
  /** How big the smallest text is, in metres. */
  size: number;
}) {
  const edge = shape === "round" ? { x: -width * 0.36, y: -width * 0.36 } : { x: -width / 2, y: -depth / 2 };
  const { x, y } = placePoint({ x: 0, y: 0 }, edge, rotation ?? 0);
  const icon = size * 1.05;
  return (
    <g className="room-lock" transform={`translate(${x} ${y})`}>
      <circle r={size * 0.85} />
      <use href="#icon-lock" x={-icon / 2} y={-icon / 2} width={icon} height={icon} />
    </g>
  );
}
