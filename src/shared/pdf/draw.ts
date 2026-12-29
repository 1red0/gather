import type { PDFFont, RGB } from "pdf-lib";

import { COLORS } from "./colors";
import { MARGIN, PAGE_WIDTH } from "./page";
import type { Pdf } from "./pdf";

export interface TextStyle {
  size: number;
  /** The regular one unless given. */
  font?: PDFFont;
  color?: RGB;
  /** Where the text's top sits; the current line unless given. */
  top?: number;
}

/** One line of text, starting at `x`. */
export function text(pdf: Pdf, value: string, x: number, { size, font, color, top }: TextStyle): void {
  pdf.page.drawText(value, {
    x,
    y: (top ?? pdf.y) - size,
    size,
    font: font ?? pdf.regular,
    color: color ?? COLORS.ink,
  });
}

/** Text ending at `right`. */
export function textRight(pdf: Pdf, value: string, right: number, style: TextStyle): void {
  text(pdf, value, right - (style.font ?? pdf.regular).widthOfTextAtSize(value, style.size), style);
}

/** Text with its middle at `center`. */
export function textCentered(pdf: Pdf, value: string, center: number, style: TextStyle): void {
  text(pdf, value, center - (style.font ?? pdf.regular).widthOfTextAtSize(value, style.size) / 2, style);
}

/** A level line from `left` to `right`. */
export function line(
  pdf: Pdf,
  { left, right, y, thickness = 0.5, color = COLORS.line }: LineStyle & { left: number; right: number; y: number },
): void {
  pdf.page.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness, color });
}

interface LineStyle {
  thickness?: number;
  color?: RGB;
}

/** A line across the page, under what was drawn last. */
export function rule(pdf: Pdf, style: LineStyle = {}): void {
  line(pdf, { left: MARGIN, right: PAGE_WIDTH - MARGIN, y: pdf.y, ...style });
}

/** A box in the app's soft colour, for a number or a table: `top` is its upper edge. */
export function softBox(
  pdf: Pdf,
  { x, top, width, height }: { x: number; top: number; width: number; height: number },
): void {
  pdf.page.drawRectangle({
    x,
    y: top - height,
    width,
    height,
    color: COLORS.soft,
    borderColor: COLORS.line,
    borderWidth: 0.5,
  });
}
