import { smoothLine, type Point } from "@/lib/client/invitation";

/*
 * Heart-shaped leaves with their veins, in one ink that follows the wedding's
 * colours: very large and pale behind a page's title, small on the numbers.
 * Drawn by hand as two lines; decoration only, hidden from screen readers.
 */

/** One leaf, 100 high: its foot at 0,0 and its tip above it. */
const EDGE = "M0,-15C-3,8 -46,14 -51,-24C-55,-58 -19,-72 1,-101C16,-73 55,-57 51,-25C47,12 6,9 0,-15Z";
const VEINS = "M0,-15C2,-42 -1,-70 1,-97M0,-17C-9,-3 -24,1 -38,-5M-14,-5C-19,-9 -28,-11 -37,-10M1,-17C10,-4 23,0 37,-6M14,-6C20,-10 28,-12 38,-11M0,-28C-15,-25 -32,-28 -46,-37M-17,-26C-24,-20 -34,-18 -45,-20M1,-30C16,-26 32,-30 46,-38M17,-27C25,-21 35,-19 46,-22M1,-45C-10,-46 -24,-52 -35,-61M-13,-47C-20,-44 -30,-44 -40,-48M1,-47C12,-48 24,-53 34,-62M14,-49C22,-46 30,-46 40,-50M1,-63C-6,-65 -13,-70 -19,-77M1,-65C7,-67 14,-72 19,-78M1,-78C-3,-80 -7,-83 -9,-87M1,-79C5,-81 8,-84 10,-88M0,-15L0,2";

interface HeartLeaf {
  x: number;
  y: number;
  height: number;
  turn: number;
  /** Width of its outline, in pixels. */
  line?: number;
}

const Leaf = ({ x, y, height, turn, line = 1.4 }: HeartLeaf) => (
  <g transform={`translate(${x},${y}) rotate(${turn}) scale(${height / 100})`} strokeWidth={Math.round((line * 10000) / height) / 100}>
    <path className="heart-leaf-edge" d={EDGE} />
    <path className="heart-leaf-veins" d={VEINS} strokeWidth={Math.round((line * 7000) / height) / 100} />
  </g>
);

const Leaves = ({ className, width, height, leaves, stem }: { className: string; width: number; height: number; leaves: readonly HeartLeaf[]; stem?: string }) => (
  <svg className={`heart-leaves ${className}`} viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true">
    {stem && <path className="heart-leaf-veins" d={stem} strokeWidth="1.4" />}
    {leaves.map((leaf, index) => <Leaf key={index} {...leaf} />)}
  </svg>
);

/** Behind a page's title, cut off by the edge of the page. */
export const PageLeaves = () => (
  <>
    <Leaves className="page-leaves art-wide" width={760} height={520} leaves={[{ x: 664, y: 118, height: 470, turn: -68, line: 1.6 }, { x: 200, y: -28, height: 220, turn: -150 }]} />
    <Leaves className="page-leaves art-narrow" width={320} height={240} leaves={[{ x: 284, y: 66, height: 215, turn: -62 }]} />
  </>
);

/** In the corners of the sign-in page. */
export const CornerLeaves = () => (
  <div className="corner-leaves" aria-hidden="true">
    <Leaves className="art-wide at-top" width={700} height={560} leaves={[{ x: 150, y: 110, height: 560, turn: 128, line: 1.8 }, { x: 560, y: -30, height: 230, turn: 196 }]} />
    <Leaves className="art-wide at-foot" width={700} height={650} leaves={[{ x: 530, y: 530, height: 600, turn: -38, line: 1.8 }]} />
    <Leaves className="art-narrow at-top" width={300} height={240} leaves={[{ x: 60, y: 26, height: 230, turn: 112 }]} />
    <Leaves className="art-narrow at-foot" width={320} height={260} leaves={[{ x: 270, y: 220, height: 250, turn: -52 }]} />
  </div>
);

/** One repeat of the vine in the menu; the line runs one step past each end, so that the repeats join. */
const STEP = 120;
const REPEAT = 4 * STEP;
const CLIMB = smoothLine(Array.from({ length: 7 }, (_, index): Point => [index % 2 ? 214 : 236, REPEAT + STEP - index * STEP]));
const CLIMBING = Array.from({ length: 7 }, (_, index): HeartLeaf => {
  const { x, y, angle } = CLIMB.at((1 + ((index + 0.5) / 7) * 4) / 6);
  return { x: Math.round(x), y: Math.round(y), height: 60 + ((index * 19) % 42), turn: Math.round(angle + (index % 2 ? 1 : -1) * (48 + ((index * 5) % 16))), line: 1.3 };
});
export const MenuLeaves = () => (
  <div className="menu-leaves" aria-hidden="true">
    {[0, 1, 2, 3].map((repeat) => <Leaves key={repeat} className="is-climbing" width={252} height={REPEAT} stem={CLIMB.d} leaves={CLIMBING} />)}
  </div>
);

/** On a number's card, in the card's own accent. */
export const NumberLeaf = ({ kind }: { kind: number }) => <Leaves className="number-leaf" width={30} height={30} leaves={[{ x: 15, y: 31, height: 31, turn: kind % 2 ? 14 : -14 }]} />;

/** On an empty page. */
export const EmptyLeaves = () => (
  <Leaves className="empty-art empty-leaves" width={190} height={124} stem="M95,122C92,100 98,84 95,62" leaves={[{ x: 95, y: 64, height: 62, turn: 0 }, { x: 94, y: 100, height: 52, turn: -62 }, { x: 96, y: 92, height: 48, turn: 60 }]} />
);
