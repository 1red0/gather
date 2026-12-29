"use client";

import { type ReactNode, useId } from "react";

import { heartLine } from "@/shared/appearance/invitation-art";
import { smoothLine } from "@/shared/appearance/vine-lines";

import { Cats } from "./cats";
import { Blooms, LeavesAlong, Stem, vars } from "./growth";
import {
  DRAWING,
  GARLAND,
  GARLAND_TIP,
  HEART_LEAVES_LEFT,
  HEART_LEAVES_RIGHT,
  HEART_LEFT,
  HEART_RIGHT,
  TIP_LEFT,
  TIP_RIGHT,
} from "./heart-lines";

/** The ink heart with its flowers. With cats at its foot, or closed by more flowers; with leaves when it is a vine. */
export function HeartDrawing({
  start,
  cats,
  leafy,
  live = start + 3.2,
  children,
}: {
  start: number;
  cats?: boolean;
  leafy?: boolean;
  live?: number;
  children?: ReactNode;
}) {
  const mask = useId();
  const growth = { ...DRAWING, start: start + 0.2, lasts: 2 };
  return (
    <div className="inv-drawing">
      <svg viewBox="0 0 1680 1550" aria-hidden="true">
        <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="1680" height="1550">
          <g className="inv-pen" style={vars({ "--d": start })}>
            <path pathLength={1} d={smoothLine(HEART_LEFT).d} />
            <path pathLength={1} d={smoothLine(HEART_RIGHT).d} />
          </g>
        </mask>
        <image href={heartLine.src} width="1680" height="1550" mask={`url(#${mask})`} />
        {!cats && (
          <>
            <Stem d={smoothLine(TIP_LEFT).d} start={start + 1.1} lasts={1.2} width={5} />
            <Stem d={smoothLine(TIP_RIGHT).d} start={start + 1.1} lasts={1.2} width={4} />
          </>
        )}
      </svg>
      {leafy && (
        <>
          <LeavesAlong points={HEART_LEFT} leaves={HEART_LEAVES_LEFT} {...growth} />
          <LeavesAlong points={HEART_RIGHT} leaves={HEART_LEAVES_RIGHT} {...growth} />
        </>
      )}
      <Blooms blooms={cats ? GARLAND : [...GARLAND, ...GARLAND_TIP]} {...DRAWING} start={start + 0.7} lasts={1} />
      {cats && <Cats drawn={start + 1.5} live={live} />}
      {children}
    </div>
  );
}
