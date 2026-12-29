import type { KeyboardEvent, MouseEvent, PointerEvent, ReactNode } from "react";

import { isSame, type Item, type Moving } from "../../model/room/items";
import type { Point } from "../../model/room/types";
import type { GuestDrop } from "../../hooks/useGuestDrop";

/** What everything drawn on the plan answers to. */
export interface PlanControls {
  selected: Item | null;
  moving: Moving | null;
  onPress: (event: PointerEvent, item: Item, at: Point) => void;
  onClick: (event: MouseEvent, item: Item) => void;
  onKey: (event: KeyboardEvent, item: Item, at: Point) => void;
}

/** Class names that apply, in one string. */
export const classes = (names: Record<string, boolean>): string =>
  Object.keys(names)
    .filter((name) => names[name])
    .join(" ");

/** A table or room item where it stands: to select, drag and move with the arrow keys. */
export function ItemOnPlan({
  item,
  at,
  className,
  label,
  title,
  controls: { selected, moving, onPress, onClick, onKey },
  dropProps,
  children,
}: {
  item: Item;
  at: Point;
  className: string;
  /** What a screen reader says. */
  label: string;
  title: string;
  controls: PlanControls;
  dropProps?: ReturnType<GuestDrop["dropProps"]>;
  children: ReactNode;
}) {
  const state = classes({ "is-selected": isSame(selected, item), "is-dragging": isSame(moving, item) });
  return (
    <g
      data-item={`${item.type}-${item.id}`}
      className={`${className}${state && ` ${state}`}`}
      transform={`translate(${at.x} ${at.y})`}
      tabIndex={0}
      role="button"
      aria-pressed={isSame(selected, item)}
      aria-label={label}
      onPointerDown={(event) => onPress(event, item, at)}
      onClick={(event) => onClick(event, item)}
      onKeyDown={(event) => onKey(event, item, at)}
      {...dropProps}
    >
      <title>{title}</title>
      {children}
    </g>
  );
}
