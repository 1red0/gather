/** The vines on the pages: by the menu, in a corner, on an empty page and on a number's card. */
import { Leaf, Vine } from "./PlantPieces";
import { type Bloom, POT } from "./plant-shapes";
import type { Point } from "./vine-lines";
import { itemAt } from "@/shared/item-at";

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
    blooms={itemAt(SPRIG_BLOOMS, kind % SPRIG_BLOOMS.length)}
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
