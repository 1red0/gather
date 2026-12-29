/** Where each look's leaves and flowers go, in pixels of their own drawing. */
import type { VineShape } from "@/shared/appearance/plant-shapes";
import { itemAt } from "@/shared/item-at";

/** A flower by its middle. */
export type Laid = readonly [kind: "heart" | 4 | 6 | 8 | 9 | 10 | 12 | 13, x: number, y: number, size: number];

/** Over the top right corner, down to the height of the title (88 points). */
export const TITLE_BRANCH: VineShape = {
  points: [
    [318, 92],
    [298, 66],
    [262, 44],
    [206, 30],
    [142, 34],
    [82, 20],
    [14, 26],
  ],
  count: 17,
  from: 24,
  to: 36,
  blooms: [
    [0.24, 24],
    [0.55, 18],
    [0.86, 14],
  ],
};

/** Within the margin of the other pages. */
export const PAGE_BRANCH: VineShape = {
  points: [
    [162, 58],
    [142, 40],
    [116, 22],
    [78, 16],
    [38, 10],
    [6, 8],
  ],
  count: 9,
  from: 20,
  to: 28,
  blooms: [
    [0.33, 19],
    [0.68, 13],
  ],
};

export const TITLE_FLOWERS: readonly Laid[] = [
  [13, 280, 40, 92],
  [6, 212, 24, 42],
  [12, 174, 48, 36],
  ["heart", 136, 26, 24],
  [10, 104, 46, 24],
  [4, 74, 28, 15],
  [8, 234, 70, 34],
  [9, 188, 80, 13],
  ["heart", 38, 48, 16],
];

export const PAGE_FLOWERS: readonly Laid[] = [
  [13, 116, 34, 56],
  [6, 74, 22, 30],
  ["heart", 48, 44, 18],
  [12, 104, 64, 20],
  [4, 70, 56, 12],
  [9, 26, 26, 12],
];

/** One beside each number, in turn. */
export const NUMBER_FLOWERS: readonly Laid[] = [
  [8, 13, 13, 25],
  ["heart", 13, 13, 20],
  [12, 13, 13, 25],
  [10, 13, 13, 21],
];

const SPRIG_FLOWERS = [8, "heart", 10, "heart"] as const;

/** A small sprig beside a number, with the flower of its turn. */
export const numberSprig = (turn: number): VineShape => ({
  points: [
    [24, 52],
    [22, 36],
    [26, 20],
    [24, 8],
  ],
  count: 5,
  from: 17,
  to: 21,
  blooms: [[1, 20, itemAt(SPRIG_FLOWERS, turn % SPRIG_FLOWERS.length)]],
});

/** How far below the drawing's top the pots stand: level with the foot of the title. */
const GROUND = 106;
/** Pots are drawn at half the size of POT, which is 106 high. */
export const POT_TOP = GROUND - 53;
const POT_RIM = 66 / 2 + POT_TOP;

/** A plant in a pot, or only two leaves of one. */
const potted = (height: number, kind: 12 | 13, size: number): VineShape => ({
  points: [
    [0, POT_RIM + 2],
    [-3, POT_RIM - height * 0.4],
    [3, POT_RIM - height * 0.75],
    [0, POT_RIM - height],
  ],
  count: 4,
  from: 15,
  to: 21,
  share: [0.15, 0.8],
  blooms: [[1, size, kind]],
});
const SEEDLING: VineShape = {
  points: [
    [0, POT_RIM + 2],
    [-1, POT_RIM - 8],
    [0, POT_RIM - 14],
  ],
  count: 2,
  from: 17,
  to: 19,
  blooms: [],
};

/** Pots beside the title by their distance from the left, each grown a little more than the one before. */
export const POTS: ReadonlyArray<readonly [x: number, plant: VineShape]> = [
  [24, SEEDLING],
  [76, potted(42, 12, 24)],
  [130, potted(56, 13, 42)],
];

const edgeFlower = (height: number, kind: "heart" | 8 | 10 | 12, size: number): VineShape => ({
  points: [
    [0, 4],
    [-3, -height * 0.4],
    [2, -height * 0.75],
    [0, -height],
  ],
  count: 3,
  from: 13,
  to: 17,
  share: [0.2, 0.8],
  blooms: [[1, size, kind]],
});

/** Growing from the lower edge of every page: the same without pots. */
export const EDGE_FLOWERS: ReadonlyArray<readonly [x: number, plant: VineShape]> = [
  [10, edgeFlower(26, 10, 15)],
  [34, edgeFlower(38, 12, 20)],
  [60, edgeFlower(22, "heart", 14)],
  [84, edgeFlower(34, 8, 20)],
];
