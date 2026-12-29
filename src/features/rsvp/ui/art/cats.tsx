"use client";

import { catsColour, catsInk, hatColour, hatInk, tailColour, tailInk } from "@/shared/appearance/invitation-art";

import { Piece, vars } from "./growth";

const Lid = ({
  x,
  y,
  width,
  height,
  yellow,
  start,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  yellow?: boolean;
  start: number;
}) => (
  <g className={`inv-lid${yellow ? " is-yellow" : ""}`} style={vars({ "--d": start })}>
    <ellipse cx={x} cy={y} rx={width} ry={height} />
    <path d={`M${x - width + 2},${y} q${width - 2},${height * 0.6} ${2 * width - 4},0`} />
  </g>
);

/** Bride and groom: sketched, then painted when `drawn` says so (already there without it). They blink, a tail sways, and the groom tips his hat from `live` on. */
export function Cats({ drawn, live }: { drawn?: number; live?: number }) {
  const layer = (className: string, ink: { src: string }, colour: { src: string }) => (
    <div className={className} style={live === undefined ? undefined : vars({ "--hat": live, "--sway": live + 0.8 })}>
      {drawn !== undefined && <Piece art={ink} className="inv-sketch" style={vars({ "--d": drawn })} />}
      <Piece
        art={colour}
        className={drawn === undefined ? undefined : "inv-paint"}
        style={drawn === undefined ? undefined : vars({ "--d": drawn + 0.75 })}
      />
    </div>
  );
  return (
    <div className={`inv-cats${live === undefined ? "" : " is-live"}`}>
      {layer("inv-tail", tailInk, tailColour)}
      {layer("inv-bodies", catsInk, catsColour)}
      {layer("inv-hat", hatInk, hatColour)}
      {live !== undefined && (
        <svg viewBox="0 0 1680 1550" aria-hidden="true">
          <Lid x={634} y={940} width={15} height={16} start={live + 0.2} />
          <Lid x={768} y={938} width={15} height={16} start={live + 0.2} />
          <Lid x={937} y={953} width={15} height={18} yellow start={live + 1.3} />
          <Lid x={1077} y={971} width={17} height={19} yellow start={live + 1.3} />
        </svg>
      )}
    </div>
  );
}
