/** Numbers drawn as stems: a leaf for each seat, and a cost as long as it is large. */
import type { CSSProperties } from "react";

import { Flower, Leaf, place } from "./PlantPieces";
import {
  type Bloom,
  COST_WAVES,
  costLeaves,
  leafArt,
  type Seat,
  SEAT_WAVES,
  seatAt,
  seatLeaves,
  type StemLeaf,
  wave,
} from "./plant-shapes";
import { type Point, smoothLine } from "./vine-lines";

/** A leaf that isn't there yet, or one too many. */
const OutlineLeaf = ({ seat, style }: { seat: Exclude<Seat, "taken">; style?: CSSProperties }) => (
  <svg className={`plant-outline is-${seat}`} style={style} viewBox="-7 -27 14 28">
    <path d="M0,0C-7,-8 -6,-19 0,-26C6,-19 7,-8 0,0Z" />
  </svg>
);

/** A stem as long as the box it is in, whatever its width. */
const Stem = ({ waves }: { waves: number }) => {
  const steps = waves * 4;
  const points = Array.from({ length: steps + 1 }, (_, index): Point => [
    (index / steps) * 100,
    wave(index / steps, waves) + 5,
  ]);
  return (
    <svg className="plant-line" viewBox="0 0 100 10" preserveAspectRatio="none">
      <path className="plant-stem" d={smoothLine(points).d} />
    </svg>
  );
};

const stemSpot = ({ at, y }: StemLeaf) => ({ left: `${at}%`, top: `calc(50% + ${y}px)` });

/** A table's stem: a leaf for each seat, painted once someone sits there. A full table gets a heart. */
export const SeatStem = ({ capacity, taken }: { capacity: number; taken: number }) => (
  <div className="plant seat-stem" aria-hidden="true">
    <Stem waves={SEAT_WAVES} />
    {seatLeaves(capacity, taken).map((leaf, index) => {
      const spot = stemSpot(leaf);
      return leaf.seat === "taken" ? (
        <Leaf key={index} art={leaf.art} {...spot} height={27} turn={leaf.turn} delay={150 + leaf.at * 5} />
      ) : (
        <OutlineLeaf key={index} seat={leaf.seat} style={place({ ...spot, "--r": `${leaf.turn}deg` })} />
      );
    })}
    {capacity > 0 && taken === capacity && <Flower left="100%" top="50%" size={19} delay={700} />}
  </div>
);

/** The same seats as a row of small leaves, on the seating cards. */
export const SeatLeaves = ({ capacity, taken }: { capacity: number; taken: number }) => (
  <div className="seat-leaves" aria-hidden="true">
    {Array.from({ length: Math.max(capacity, taken) }, (_, index) => {
      const seat = seatAt(index, capacity, taken);
      return seat === "taken" ? (
        <span key={index} className={`leaf-${leafArt(index)}`} />
      ) : (
        <OutlineLeaf key={index} seat={seat} />
      );
    })}
  </div>
);

const COST_FLOWERS: readonly Bloom[] = [5, 8, 12, 6, 10, 7];

/** A cost as a stem, longest for the largest, with a flower at its end. Nothing grows for a cost of zero. */
export const CostStem = ({ percent, kind }: { percent: number; kind: number }) => {
  const length = Math.max(4, Math.min(100, percent));
  return (
    <div className="plant cost-stem" aria-hidden="true">
      {percent > 0 && (
        <>
          <div className="cost-stem-grown" style={{ clipPath: `inset(-12px ${100 - length}% -12px -12px)` }}>
            <Stem waves={COST_WAVES} />
          </div>
          {costLeaves(length).map((leaf, index) => (
            <Leaf
              key={index}
              art={leaf.art}
              {...stemSpot(leaf)}
              height={17}
              turn={leaf.turn}
              delay={100 + leaf.at * 5}
            />
          ))}
          <Flower
            kind={COST_FLOWERS[kind % COST_FLOWERS.length]}
            turn={kind * 20}
            left={`${length}%`}
            top={`calc(50% + ${wave(length / 100, COST_WAVES)}px)`}
            size={18}
            delay={100 + length * 5}
          />
        </>
      )}
    </div>
  );
};
