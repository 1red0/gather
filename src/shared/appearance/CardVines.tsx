/** The plants around the sign-in card. */
import { Flower, Leaf, Vine } from "./PlantPieces";
import { type Bloom, leafArt } from "./plant-shapes";
import { smoothLine } from "./vine-lines";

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
