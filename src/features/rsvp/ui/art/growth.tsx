"use client";

import type { CSSProperties } from "react";

import { BLOOMS, HEARTS, LEAVES } from "@/shared/appearance/invitation-art";
import { type Point, smoothLine } from "@/shared/appearance/vine-lines";
import { itemAt } from "@/shared/item-at";
import "../invitation.css";

/*
 * What the drawings of the invitations are made of: watercolour pieces cut from the
 * couple's own save the date (cats, flowers, hearts), pen lines that draw themselves,
 * and leaves that unfold along them. Every piece moves by CSS (../invitation.css);
 * --d says when it starts.
 */

/** Inline style with CSS custom properties; numbers under "--d" and the like are seconds. */
export const vars = (values: Record<string, string | number>): CSSProperties =>
  Object.fromEntries(
    Object.entries(values).map(([name, value]) => [
      name,
      name.startsWith("--") && typeof value === "number" ? `${Math.round(value * 100) / 100}s` : value,
    ]),
  );

/** The pieces are already small and must all be there when the drawing starts, so no lazy loading. */
export const Piece = ({
  art,
  className,
  style,
}: {
  art: { src: string };
  className?: string | undefined;
  style?: CSSProperties | undefined;
}) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src={art.src} alt="" className={className} style={style} draggable={false} />
);

const percent = (value: number, of: number) => `${Math.round((value / of) * 10000) / 100}%`;

export type Leaf = readonly [share: number, side: 1 | -1, leaf: number, height: number, turn?: number];

/** A flower or heart by its middle: which, x, y, width, and at which share of the growth it opens. */
export type Bloom = readonly [bloom: number, x: number, y: number, width: number, share: number];

interface Growth {
  width: number;
  height: number;
  /** When it starts growing and how long it takes. */
  start: number;
  lasts: number;
}

/** A pen line that draws itself. */
export const Stem = ({ d, start, lasts, width = 1.7 }: { d: string; start: number; lasts: number; width?: number }) => (
  <path className="inv-stem" pathLength={1} d={d} strokeWidth={width} style={vars({ "--t": lasts, "--d": start })} />
);

/** Leaves that unfold along a line as it grows. */
export function LeavesAlong({
  points,
  leaves,
  width,
  height,
  start,
  lasts,
}: Growth & { points: readonly Point[]; leaves: readonly Leaf[] }) {
  const line = smoothLine(points);
  return leaves.map(([share, side, leaf, tall, turn = 0], index) => {
    const { x, y, angle } = line.at(share);
    const art = itemAt(LEAVES, leaf);
    return (
      <Piece
        key={index}
        art={art}
        className="inv-leaf"
        style={vars({
          left: percent(x, width),
          top: percent(y, height),
          width: percent((tall * art.width) / art.height, width),
          "--r": `${Math.round(angle + side * 52 + turn)}deg`,
          "--in": `${-side * 45}deg`,
          "--d": start + lasts * (0.08 + share * 0.85),
        })}
      />
    );
  });
}

export const Blooms = ({
  blooms,
  width,
  height,
  start,
  lasts,
  hearts,
}: Growth & { blooms: readonly Bloom[]; hearts?: boolean }) =>
  blooms.map(([bloom, x, y, wide, share], index) => (
    <Piece
      key={index}
      art={itemAt(hearts ? HEARTS : BLOOMS, bloom)}
      className="inv-bloom"
      style={vars({
        left: percent(x, width),
        top: percent(y, height),
        width: percent(wide, width),
        "--d": start + lasts * share + 0.25,
      })}
    />
  ));
