import type { ReactNode } from "react";

/** How much bigger than on the plan its text is drawn. */
export const TEXT_UNIT = 100;

/**
 * Text on the plan, centred on (x, y) in metres. Safari (iPhone included) lays out SVG text with a
 * font size under 1 unit wrongly: letters drift, overlap or sit off-centre once the plan scales it
 * up. So the text is drawn 100 times bigger and scaled back down. Centred with dy, since Safari
 * doesn't pass dominant-baseline on to tspans.
 */
export const PlanText = ({
  x = 0,
  y = 0,
  size,
  rotate = 0,
  className,
  children,
}: {
  x?: number;
  y?: number;
  size: number;
  rotate?: number;
  className: string;
  children: ReactNode;
}) => (
  <text
    className={className}
    transform={`translate(${x} ${y})${rotate ? ` rotate(${rotate})` : ""} scale(${1 / TEXT_UNIT})`}
    textAnchor="middle"
    dy="0.35em"
    fontSize={size * TEXT_UNIT}
  >
    {children}
  </text>
);
