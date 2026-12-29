import type { CSSProperties } from "react";

import { smoothLine, type Point } from "@/lib/client/invitation";
import {
  COST_WAVES,
  costLeaves,
  growVine,
  leafArt,
  onWreath,
  POT,
  seatAt,
  seatLeaves,
  SEAT_WAVES,
  wave,
  wreath,
  WREATH,
  type Bloom,
  type Seat,
  type StemLeaf,
  type VineShape,
} from "@/lib/client/plants";
import "./plants.css";
import "./lettering.css";

/*
 * The app's plants: a vine with red hearts at the edge of the pages, flowers,
 * and numbers that grow (a leaf per seat, a wreath of yes answers, a stem per
 * cost). The leaves, hearts and flowers are the invitations' own drawings.
 * All of it is decoration: hidden from screen readers, never in the way of a
 * tap, and always beside the number it draws. Look.tsx decides which of them
 * a wedding's app shows.
 */

const place = (values: Record<string, string | number>) => values as CSSProperties;

const Leaf = ({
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

const Flower = ({
  kind = "heart",
  left,
  top,
  size,
  turn = -8,
  delay = 0,
}: {
  kind?: Bloom;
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

const px = (value: number) => `${Math.round(value * 10) / 10}px`;

/** A piece of vine of a fixed size. */
function Vine({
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

/** One repeat of the vine by the menu. The line starts and ends one step outside it, so that the repeats join. */
const REPEAT = 496;
const STEP = 62;
const CLIMB: readonly Point[] = Array.from(
  { length: REPEAT / STEP + 3 },
  (_, index) => [index % 2 ? 26 : 12, REPEAT + STEP - index * STEP] as const,
);
const INSIDE = STEP / (REPEAT + 2 * STEP);
const MenuVineRepeat = () => (
  <Vine
    className="is-climbing"
    width={40}
    height={REPEAT}
    points={CLIMB}
    count={16}
    share={[INSIDE, 1 - INSIDE]}
    blooms={[
      [0.27, 19],
      [0.62, 16],
    ]}
  />
);

/** The vine that climbs between the menu and the page, whatever the screen's height, and the branch that curls over the page's top. */
export const MenuVine = () => (
  <>
    <div className="menu-vine" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((repeat) => (
        <MenuVineRepeat key={repeat} />
      ))}
    </div>
    <Vine
      className="menu-branch"
      width={180}
      height={100}
      points={[
        [14, 92],
        [24, 62],
        [46, 34],
        [84, 14],
        [130, 16],
        [174, 4],
      ]}
      count={9}
      from={22}
      to={34}
      share={[0.12, 1]}
      blooms={[
        [0.36, 20],
        [0.75, 14],
      ]}
    />
  </>
);

/** Without the menu beside the page: a branch in its top corner. */
export const CornerBranch = () => (
  <Vine
    className="corner-branch"
    width={156}
    height={60}
    points={[
      [162, 58],
      [142, 40],
      [116, 22],
      [78, 14],
      [38, 4],
      [6, -2],
    ]}
    count={9}
    from={20}
    to={30}
    blooms={[
      [0.33, 20],
      [0.68, 13],
    ]}
  />
);

/** On an empty page. */
export const EmptySprig = () => (
  <Vine
    className="empty-art"
    width={230}
    height={84}
    points={[
      [8, 64],
      [50, 42],
      [96, 56],
      [140, 38],
      [186, 52],
      [224, 36],
    ]}
    count={12}
    from={24}
    to={40}
    blooms={[
      [0.5, 26],
      [0.66, 15],
    ]}
  />
);

const SIDE_LEAVES = 16;

/** Around the top left corner of the sign-in card and down its side, as tall as the card. */
export const CardVine = () => (
  <>
    <div className="plant card-side" aria-hidden="true">
      <svg viewBox="0 0 24 100" preserveAspectRatio="none">
        <path
          className="plant-stem"
          d={
            smoothLine([
              [12, 0],
              [4, 16],
              [15, 33],
              [4, 50],
              [15, 67],
              [5, 84],
              [12, 100],
            ]).d
          }
        />
      </svg>
      {Array.from({ length: SIDE_LEAVES }, (_, index) => (
        <Leaf
          key={index}
          art={leafArt(index * 2)}
          left="10px"
          top={`${((index + 0.5) / SIDE_LEAVES) * 100}%`}
          height={26 + ((index * 7) % 10) * 1.6}
          turn={index % 2 ? 52 : -52}
        />
      ))}
      <Flower left="6px" top="48%" size={18} turn={10} />
    </div>
    <Vine
      className="card-top"
      width={290}
      height={60}
      points={[
        [12, 60],
        [16, 38],
        [54, 14],
        [140, 22],
        [216, 12],
        [284, 22],
      ]}
      count={12}
      from={24}
      to={38}
      share={[0.06, 1]}
      blooms={[
        [0.13, 24],
        [0.72, 17],
      ]}
    />
    <Vine
      className="card-foot"
      width={90}
      height={40}
      points={[
        [12, 0],
        [22, 20],
        [50, 28],
        [84, 30],
      ]}
      count={4}
      from={24}
      to={32}
      share={[0.25, 1]}
      blooms={[[0.2, 28]]}
    />
  </>
);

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

/** The share of guests who said yes, as a wreath that closes at 100%. The number goes in its middle; without a label there is only the wreath. */
export function AnswerWreath({ percent, label }: { percent: number; label?: string }) {
  const { stem, leaves, hearts } = wreath(percent);
  const end = onWreath(percent);
  const { size, radius } = WREATH;
  return (
    <div className="plant answer-wreath">
      <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} />
        <path className="plant-stem" d={stem} />
      </svg>
      <div aria-hidden="true">
        {leaves.map((leaf, index) => (
          <Leaf
            key={index}
            art={leaf.art}
            left={px(leaf.x)}
            top={px(leaf.y)}
            height={30}
            turn={leaf.turn}
            delay={100 + leaf.at * 7}
          />
        ))}
        {hearts.map(({ x, y }, index) => (
          <Flower key={index} left={px(x)} top={px(y)} size={[22, 16, 19, 16][index]} delay={200 + index * 175} />
        ))}
        {percent > 8 && percent < 100 && (
          <Flower kind={12} turn={40} left={px(end.x)} top={px(end.y)} size={26} delay={100 + percent * 7} />
        )}
      </div>
      {label && (
        <p>
          <strong>{Math.round(percent)}%</strong> <span>{label}</span>
        </p>
      )}
    </div>
  );
}

/** On a number's card: a sprig that ends in a flower, a heart or a bud. */
const SPRIG_BLOOMS: ReadonlyArray<ReadonlyArray<readonly [number, number, Bloom?]>> = [
  [[1, 20, 8]],
  [[1, 19]],
  [[1, 17, 10]],
  [],
];
export const NumberSprig = ({ kind }: { kind: number }) => (
  <Vine
    className="number-sprig"
    width={44}
    height={52}
    points={[
      [22, 52],
      [20, 36],
      [24, 20],
      [22, 8],
    ]}
    count={5}
    from={17}
    to={21}
    blooms={SPRIG_BLOOMS[kind % SPRIG_BLOOMS.length]}
  />
);

/** On an empty page: something just planted. */
export const Seedling = () => (
  <div className="plant empty-art" style={{ width: 120, height: 110 }} aria-hidden="true">
    <svg viewBox="0 0 120 110">
      <path className="plant-pot" d={POT.pot} />
      <path className="plant-stem" d={POT.stem} />
    </svg>
    <Leaf art={0} left="60px" top="44px" height={34} turn={-38} />
    <Leaf art={1} left="60px" top="48px" height={30} turn={48} />
  </div>
);

/** Flowers that grow from the top edge of the sign-in card: [from the left, or from the right when negative; height; flower; its size]. */
const CARD_FLOWERS: ReadonlyArray<readonly [at: number, height: number, kind: Bloom, size: number]> = [
  [20, 52, 12, 28],
  [48, 84, 13, 46],
  [82, 44, 7, 22],
  [-120, 40, 10, 20],
  [-88, 70, 8, 30],
  [-54, 98, 14, 46],
  [-22, 56, "heart", 20],
];
export const CardFlowers = () => (
  <div className="card-flowers" aria-hidden="true">
    {CARD_FLOWERS.map(([at, height, kind, size]) => (
      <div key={at} style={{ left: at < 0 ? `calc(100% - ${10 - at}px)` : `${at - 10}px` }}>
        <Vine
          className="card-flower"
          width={20}
          height={height}
          points={[
            [10, height + 4],
            [6, height * 0.6],
            [13, height * 0.25],
            [10, 0],
          ]}
          count={3}
          from={18}
          to={26}
          share={[0.1, 0.8]}
          blooms={[[1, size, kind]]}
        />
      </div>
    ))}
  </div>
);

/** Flowers laid out by hand, each by its middle: [flower, left, top, size]; a negative place counts from the other side. */
type Laid = readonly [kind: Bloom, left: number, top: number, size: number];
const from = (value: number) => (value < 0 ? `calc(100% - ${-value}px)` : `${value}px`);
const Flowers = ({ className, flowers }: { className: string; flowers: readonly Laid[] }) => (
  <div className={`plant ${className}`} aria-hidden="true">
    {flowers.map(([kind, left, top, size], index) => (
      <Flower key={index} kind={kind} left={from(left)} top={from(top)} size={size} turn={((index * 17) % 40) - 20} />
    ))}
  </div>
);

/** In the top right corner of a page. */
export const PageFlowers = () => (
  <>
    <Flowers
      className="page-flowers art-wide"
      flowers={[
        [13, 280, 36, 92],
        [6, 212, 22, 42],
        [12, 174, 46, 36],
        ["heart", 136, 24, 24],
        [10, 104, 44, 24],
        [4, 74, 26, 15],
        [8, 234, 68, 34],
        [9, 188, 78, 13],
        ["heart", 38, 46, 16],
      ]}
    />
    <Flowers
      className="page-flowers art-narrow"
      flowers={[
        [13, 116, 34, 56],
        [6, 74, 22, 30],
        ["heart", 48, 44, 18],
        [12, 110, 68, 20],
        [4, 70, 60, 12],
        [9, 26, 24, 12],
      ]}
    />
  </>
);

export const EmptyFlowers = () => (
  <Flowers
    className="empty-art empty-flowers"
    flowers={[
      [14, 85, 34, 54],
      [6, 46, 42, 32],
      [8, 124, 42, 34],
      ["heart", 18, 48, 20],
      ["heart", 152, 50, 18],
    ]}
  />
);

/** On two corners of the sign-in card. */
export const CornerFlowers = () => (
  <>
    <Flowers
      className="card-corner is-foot"
      flowers={[
        [13, 24, 104, 72],
        [14, 70, 118, 46],
        ["heart", 104, 116, 20],
        [6, 22, 52, 34],
        ["heart", 24, 22, 20],
      ]}
    />
    <Flowers
      className="card-corner is-top"
      flowers={[
        [13, 106, 34, 70],
        [6, 56, 14, 38],
        [12, 122, 84, 36],
        ["heart", 24, 20, 22],
        [10, 120, 118, 22],
        ["heart", 120, 146, 16],
      ]}
    />
  </>
);

const NUMBER_FLOWERS: ReadonlyArray<readonly [Bloom, number]> = [
  [8, 32],
  ["heart", 26],
  [12, 32],
  [10, 28],
];
export const NumberFlower = ({ kind }: { kind: number }) => {
  const [bloom, size] = NUMBER_FLOWERS[kind % NUMBER_FLOWERS.length];
  return <Flowers className="number-flower" flowers={[[bloom, 17, 17, size]]} />;
};
