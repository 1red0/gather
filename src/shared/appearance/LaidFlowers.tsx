/** Flowers laid out by hand, without a stem. */
import { Flower } from "./PlantPieces";
import type { Bloom } from "./plant-shapes";
import { itemAt } from "@/shared/item-at";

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
  const [bloom, size] = itemAt(NUMBER_FLOWERS, kind % NUMBER_FLOWERS.length);
  return <Flowers className="number-flower" flowers={[[bloom, 17, 17, size]]} />;
};
