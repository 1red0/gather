/** The pictures of the invitations: pieces of watercolour cut from the couple's own save the date, and leaves drawn to go with them. */
import bloom0 from "./bloom-0.webp";
import bloom1 from "./bloom-1.webp";
import bloom2 from "./bloom-2.webp";
import bloom3 from "./bloom-3.webp";
import bloom4 from "./bloom-4.webp";
import bloom5 from "./bloom-5.webp";
import bloom6 from "./bloom-6.webp";
import bloom7 from "./bloom-7.webp";
import bloom8 from "./bloom-8.webp";
import bloom9 from "./bloom-9.webp";
import bloom10 from "./bloom-10.webp";
import bloom11 from "./bloom-11.webp";
import bloom12 from "./bloom-12.webp";
import bloom13 from "./bloom-13.webp";
import bloom14 from "./bloom-14.webp";
import bloom15 from "./bloom-15.webp";
import catsInk from "./cats-ink.webp";
import catsColour from "./cats.webp";
import hatInk from "./hat-ink.webp";
import hatColour from "./hat.webp";
import heart from "./heart.webp";
import heartLine from "./heart-line.webp";
import leaf0 from "./leaf-0.webp";
import leaf1 from "./leaf-1.webp";
import leaf2 from "./leaf-2.webp";
import leaf3 from "./leaf-3.webp";
import leaf4 from "./leaf-4.webp";
import pawLeft from "./paw-left.webp";
import pawRight from "./paw-right.webp";
import tailInk from "./tail-ink.webp";
import tailColour from "./tail.webp";
import watercolour from "./watercolour.webp";

export {
  catsInk,
  catsColour,
  hatInk,
  hatColour,
  heartLine,
  tailInk,
  tailColour,
  heart,
  pawLeft,
  pawRight,
  watercolour,
};

export const BLOOMS = [
  bloom0,
  bloom1,
  bloom2,
  bloom3,
  bloom4,
  bloom5,
  bloom6,
  bloom7,
  bloom8,
  bloom9,
  bloom10,
  bloom11,
  bloom12,
  bloom13,
  bloom14,
  bloom15,
];

export const LEAVES = [leaf0, leaf1, leaf2, leaf3, leaf4];

/** The red hearts, small ones among the flowers included. */
export const HEARTS = [heart, bloom11, bloom3, bloom4, bloom9];

export const ALL_ART = [...BLOOMS, ...LEAVES, heartLine, catsInk, catsColour, hatInk, hatColour, tailInk, tailColour];
