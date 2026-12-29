/** Measures behind the animated invitations (src/features/rsvp/ui/Invitation.tsx): curves for the vines, and lettering that fits whatever the names are. */
import { itemAt } from "@/shared/item-at";

export type Point = readonly [x: number, y: number];

/** Drawings a guest opens by tapping; the others play by themselves. */
const TO_OPEN = ["cats-paws", "envelope"];
export const opensOnTap = (design: string): boolean => TO_OPEN.includes(design);
export const hasCats = (design: string): boolean => design.startsWith("cats-");

const STEPS = 14;

/** A smooth line through hand-placed points: its SVG path, and where it is (and which way it goes) at any share of its length. */
export function smoothLine(points: readonly Point[]): {
  d: string;
  at: (share: number) => { x: number; y: number; angle: number };
} {
  const near = (index: number) => itemAt(points, Math.min(points.length - 1, Math.max(0, index)));
  const [startX, startY] = itemAt(points, 0);
  const samples: Array<{ x: number; y: number; length: number }> = [{ x: startX, y: startY, length: 0 }];
  let d = `M${startX},${startY}`;
  for (let index = 0; index < points.length - 1; index++) {
    const [before, from, to, after] = [near(index - 1), near(index), near(index + 1), near(index + 2)] as const;
    const first: Point = [from[0] + (to[0] - before[0]) / 6, from[1] + (to[1] - before[1]) / 6];
    const second: Point = [to[0] - (after[0] - from[0]) / 6, to[1] - (after[1] - from[1]) / 6];
    d += `C${[...first, ...second, ...to].map((value) => Math.round(value * 10) / 10).join(",")}`;
    for (let step = 1; step <= STEPS; step++) {
      const u = step / STEPS;
      const [a, b, c, e] = [(1 - u) ** 3, 3 * u * (1 - u) ** 2, 3 * u * u * (1 - u), u ** 3] as const;
      const x = a * from[0] + b * first[0] + c * second[0] + e * to[0];
      const y = a * from[1] + b * first[1] + c * second[1] + e * to[1];
      const last = itemAt(samples, samples.length - 1);
      samples.push({ x, y, length: last.length + Math.hypot(x - last.x, y - last.y) });
    }
  }
  const total = itemAt(samples, samples.length - 1).length;
  return {
    d,
    at(share) {
      const wanted = Math.min(1, Math.max(0, share)) * total;
      const next = Math.max(
        1,
        samples.findIndex((sample) => sample.length >= wanted),
      );
      const [from, to] = [itemAt(samples, next - 1), itemAt(samples, next)] as const;
      const part = to.length === from.length ? 0 : (wanted - from.length) / (to.length - from.length);
      return {
        x: from.x + (to.x - from.x) * part,
        y: from.y + (to.y - from.y) * part,
        // 0 points up, as the leaves are drawn.
        angle: (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI + 90,
      };
    },
  };
}

/** Average width of a letter as a share of its size: capitals (and signs), small letters, spaces. */
type Lettering = readonly [capital: number, small: number, space: number];
const SCRIPT: Lettering = [0.75, 0.41, 0.27];
/** The handwriting on the postcard. */
const PEN: Lettering = [0.45, 0.275, 0.18];

function letterWidth(letter: string, [capital, small, space]: Lettering): number {
  if (letter === " ") return space;
  return letter === letter.toUpperCase() ? capital : small;
}

const widthOf = (line: string, lettering: Lettering): number =>
  Array.from(line).reduce((sum, letter) => sum + letterWidth(letter, lettering), 0);

const fitted = (lines: readonly string[], lettering: Lettering, max: number, width: number): number =>
  Math.round(Math.min(max, width / Math.max(0.1, ...lines.map((line) => widthOf(line, lettering)))) * 1000) / 1000;

/** The largest size, up to `max`, at which the longest line fits in `width` (same unit). */
export const fittingSize = (lines: readonly string[], max: number, width: number): number =>
  fitted(lines, SCRIPT, max, width);
/** The same for one line written by hand. */
export const handwrittenSize = (line: string, max: number, width: number): number => fitted([line], PEN, max, width);

/** "Roxana & Andrei" as three lines; anything else stays in one piece. */
export function coupleLines(names: string): [first: string, and: string, second: string] | null {
  const words = names.trim().split(/\s+/);
  const at = words.findIndex((word) => /^(&|\+|și|si|and)$/i.test(word));
  const [first, second] = [words.slice(0, at).join(" "), words.slice(at + 1).join(" ")];
  if (at < 1 || !second || /[&+]/.test(first + second)) return null;
  return [first, itemAt(words, at), second];
}

/** The guests one under the other: "Maria Pop", "& Ion Pop". */
export const guestLines = (guests: readonly string[]): string[] =>
  guests.map((guest, index) => (index === 0 ? guest : `& ${guest}`));

/** Breaks a handwritten text between words, into lines no wider than `width`. */
function wrapWords(text: string, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const word of text.trim().split(/\s+/)) {
    const longer = lines.length > 0 ? `${lines[lines.length - 1]} ${word}` : "";
    if (longer && widthOf(longer, PEN) * size <= width) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

/** Below this, handwriting is too small to read. */
const SMALLEST = 0.036;

/** Paragraphs written by hand on a card of this width and height: as large as fits, broken into lines. */
export function handwriting(
  paragraphs: readonly string[],
  width: number,
  height: number,
  max: number,
): { size: number; paragraphs: string[][] } {
  for (let size = max; ; size -= 0.003) {
    const wrapped = paragraphs.map((paragraph) => wrapWords(paragraph, size, width));
    const lines = wrapped.flat();
    const tall = (lines.length * 1.1 + paragraphs.length * 0.34) * size;
    const fits = tall <= height && lines.every((line) => widthOf(line, PEN) * size <= width);
    if (fits || size <= SMALLEST) return { size: Math.round(size * 1000) / 1000, paragraphs: wrapped };
  }
}
