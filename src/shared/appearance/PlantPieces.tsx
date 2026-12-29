/**
 * The app's plants: a vine with red hearts at the edge of the pages, flowers,
 * and numbers that grow (a leaf per seat, a wreath of yes answers, a stem per
 * cost). The leaves, hearts and flowers are the invitations' own drawings.
 * All of it is decoration: hidden from screen readers, never in the way of a
 * tap, and always beside the number it draws. Look.tsx decides which of them
 * a wedding's app shows. These are the pieces the others are put together from.
 */
import type { CSSProperties } from "react";

import { type Bloom, growVine, type VineShape } from "./plant-shapes";
import "./plants.css";
import "./lettering.css";

export const place = (values: Record<string, string | number>) => values as CSSProperties;

export const Leaf = ({
  art,
  left,
  top,
  height,
  turn,
  delay = 0,
}: {
  art: number;
  left: string;
  top: string;
  height: number;
  turn: number;
  delay?: number;
}) => (
  <span
    className={`plant-leaf leaf-${art}`}
    style={place({ left, top, "--h": `${height}px`, "--r": `${Math.round(turn)}deg`, "--d": `${Math.round(delay)}ms` })}
  />
);

export const Flower = ({
  kind = "heart",
  left,
  top,
  size,
  turn = -8,
  delay = 0,
}: {
  kind?: Bloom | undefined;
  left: string;
  top: string;
  size: number;
  turn?: number;
  delay?: number;
}) => (
  <span
    className={`plant-bloom bloom-${kind}`}
    style={place({ left, top, "--h": `${size}px`, "--r": `${turn}deg`, "--d": `${Math.round(delay)}ms` })}
  />
);

export const px = (value: number) => `${Math.round(value * 10) / 10}px`;

/** A piece of vine of a fixed size. */
export function Vine({
  className,
  width,
  height,
  ...shape
}: { className: string; width: number; height: number } & VineShape) {
  const { stem, leaves, blooms } = growVine(shape);
  return (
    <div className={`plant ${className}`} style={{ width, height }} aria-hidden="true">
      <svg viewBox={`0 0 ${width} ${height}`}>
        <path className="plant-stem" d={stem} />
      </svg>
      {leaves.map(({ art, x, y, height: size, turn }, index) => (
        <Leaf key={index} art={art} left={px(x)} top={px(y)} height={size} turn={turn} />
      ))}
      {blooms.map(({ at, x, y, size, kind }) => (
        <Flower key={at} kind={kind} left={px(x)} top={px(y)} size={size} />
      ))}
    </div>
  );
}
