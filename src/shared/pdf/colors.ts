import { rgb, type RGB } from "pdf-lib";

import { shownPalette } from "@/shared/appearance/theme";
import { paletteColors, type PaletteColor } from "@/shared/appearance/palette";

export const hex = (value: string): RGB => {
  const number = Number.parseInt(value.slice(1), 16);
  return rgb(((number >> 16) & 255) / 255, ((number >> 8) & 255) / 255, (number & 255) / 255);
};

/** A colour of the wedding's palette (src/shared/appearance/palette.ts), as this browser shows it now. */
export const paletteColor = (name: PaletteColor): RGB => hex(paletteColors(shownPalette())[name]);

/** The app's colours for PDFs; read when drawing, since the couple can change the palette. */
export const COLORS = {
  get ink() {
    return paletteColor("ink");
  },
  get muted() {
    return paletteColor("muted");
  },
  get forest() {
    return paletteColor("forest");
  },
  get line() {
    return paletteColor("line-dark");
  },
  get soft() {
    return paletteColor("soft");
  },
  get leaf() {
    return paletteColor("leaf");
  },
  get lime() {
    return paletteColor("lime");
  },
  get clay() {
    return paletteColor("eyebrow");
  },
  get coral() {
    return paletteColor("coral");
  },
  get plum() {
    return paletteColor("plum");
  },
  get white() {
    return paletteColor("surface");
  },
};
