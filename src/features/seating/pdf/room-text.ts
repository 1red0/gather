import { degrees } from "pdf-lib";

import type { TextStyle } from "@/shared/pdf/draw";
import { COLORS } from "@/shared/pdf/colors";
import type { Pdf } from "@/shared/pdf/pdf";

import type { Point } from "../model/room/types";

/** One line of text that reads upwards, with its middle at a point of the page. */
export function drawUpwards(
  { page, regular }: Pdf,
  value: string,
  { x, y }: Point,
  { size, font = regular, color = COLORS.ink }: Omit<TextStyle, "top">,
): void {
  page.drawText(value, {
    x: x + size * 0.36,
    y: y - font.widthOfTextAtSize(value, size) / 2,
    size,
    font,
    color,
    rotate: degrees(90),
  });
}
