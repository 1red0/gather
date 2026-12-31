import type { KeyboardEvent, MouseEvent, PointerEvent, ReactNode } from "react";

import { isSame, itemKey, type Item, type Moving } from "../../model/room/items";
import type { Shape } from "../../model/room/shapes";
import type { Point } from "../../model/room/types";
import type { GuestDrop } from "../../hooks/useGuestDrop";
import { PlanText } from "./PlanText";

/** What everything drawn on the plan answers to. */
export interface PlanControls {
  selected: Item | null;
  /** Whether it is one of several that are picked together. */
  isPicked?: (item: Item) => boolean;
  moving: Moving | null;
  /** What the Tab key goes to: the plan is one stop. */
  stop: Item | null;
  onFocus: (item: Item) => void;
  onBlur: () => void;
  onPress: (event: PointerEvent, item: Item, at: Point) => void;
  onClick: (event: MouseEvent, item: Item) => void;
  onKey: (event: KeyboardEvent, item: Item, at: Point) => void;
}

/** Class names that apply, in one string. */
export const classes = (names: Record<string, boolean>): string =>
  Object.keys(names)
    .filter((name) => names[name])
    .join(" ");

/** How far the focus ring stands from what it is around, in metres. */
const RING_GAP = 0.12;

/** Drawn around everything the item takes, its chairs too. */
function FocusRing({ shape }: { shape: Shape }) {
  if ("radius" in shape)
    return <circle className="room-focus-ring" r={shape.radius + RING_GAP} vectorEffect="non-scaling-stroke" />;
  const { half, rotation } = shape;
  const size = { x: half.x + RING_GAP, y: half.y + RING_GAP };
  return (
    <rect
      className="room-focus-ring"
      x={-size.x}
      y={-size.y}
      width={size.x * 2}
      height={size.y * 2}
      rx={0.15}
      transform={`rotate(${rotation})`}
      vectorEffect="non-scaling-stroke"
    />
  );
}

/** Says that something is wrong here without relying on the colour. */
function Alert({ shape, size }: { shape: Shape; size: number }) {
  const far = "radius" in shape ? shape.radius * 0.72 : Math.min(shape.half.x, shape.half.y);
  return (
    <g className="room-alert" transform={`translate(${far} ${-far})`}>
      <circle r={size * 0.62} />
      <PlanText className="room-alert-mark" size={size * 0.9}>
        !
      </PlanText>
    </g>
  );
}

/** A table or room item where it stands: to select, drag and move with the arrow keys. */
export function ItemOnPlan({
  item,
  at,
  className,
  label,
  title,
  shape,
  alertSize,
  controls: { selected, isPicked, moving, stop, onPress, onClick, onKey, onFocus, onBlur },
  dropProps,
  children,
}: {
  item: Item;
  at: Point;
  className: string;
  /** What a screen reader says. */
  label: string;
  title: string;
  /** What it takes on the floor. */
  shape: Shape;
  /** How big its "!" is, in metres; null when nothing is wrong. */
  alertSize: number | null;
  controls: PlanControls;
  dropProps?: ReturnType<GuestDrop["dropProps"]>;
  children: ReactNode;
}) {
  const isChosen = isSame(selected, item) || Boolean(isPicked?.(item));
  const state = classes({ "is-selected": isChosen, "is-dragging": isSame(moving, item) });
  return (
    <g
      id={`plan-${itemKey(item)}`}
      data-item={itemKey(item)}
      className={`${className}${state && ` ${state}`}`}
      transform={`translate(${at.x} ${at.y})`}
      tabIndex={isSame(stop, item) ? 0 : -1}
      role="button"
      aria-pressed={isChosen}
      aria-label={label}
      onPointerDown={(event) => onPress(event, item, at)}
      onClick={(event) => onClick(event, item)}
      onKeyDown={(event) => onKey(event, item, at)}
      onFocus={() => onFocus(item)}
      onBlur={onBlur}
      {...dropProps}
    >
      <title>{title}</title>
      {children}
      {alertSize !== null && <Alert shape={shape} size={alertSize} />}
      <FocusRing shape={shape} />
    </g>
  );
}

/**
 * What is selected or on its way, drawn again over everything else: it is never
 * lost under another table, and can be dragged from there. Its place among the
 * others stays, since moving it in the page would take the focus and the drag away.
 */
export function RaisedItem({
  item,
  at,
  controls: { onPress, onClick },
  dropProps,
}: {
  item: Item;
  at: Point;
  controls: PlanControls;
  dropProps?: ReturnType<GuestDrop["dropProps"]>;
}) {
  return (
    <use
      className="room-raised"
      href={`#plan-${itemKey(item)}`}
      aria-hidden="true"
      onPointerDown={(event) => onPress(event, item, at)}
      onClick={(event) => onClick(event, item)}
      {...dropProps}
    />
  );
}
