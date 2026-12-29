import type { Palette } from "@/shared/domain/enums";

/**
 * The app's colours that code needs outside the stylesheet: the PDFs, the
 * palette swatches in Settings, the offline page and the browser's theme colour. Named and valued
 * like the variables in src/shared/styles/tokens.css (tests/app/colour-tokens.test.ts
 * keeps the two equal). PDFs always use these light values, whatever the screen
 * shows.
 */
export const PALETTE = {
  ink: "#1d2b24",
  muted: "#5d6a61",
  eyebrow: "#816a55",
  surface: "#ffffff",
  soft: "#f3f5ee",
  "line-dark": "#d2dacd",
  forest: "#203a2f",
  sidebar: "#203a2f",
  lime: "#d5e785",
  leaf: "#70935b",
  coral: "#d2654f",
  gold: "#e2c35a",
  plum: "#5c1238",
  "tint-peach": "#f9ede5",
  "table-red": "#b83d2d",
  "table-red-soft": "#fbe4e1",
  "table-blue": "#2f69b0",
  "table-blue-soft": "#e3edf9",
  "room-floor": "#fbfcf8",
  "room-chair-line": "#aab6a6",
  "room-item": "#eef0e7",
  "room-item-line": "#b9c2b1",
  "room-dance": "#f6efd2",
  "room-stage": "#dfe8de",
  "room-bar": "#efe6dc",
  "room-cake": "#f8e4e0",
  "room-photo": "#eef5d2",
  "room-candy": "#fbe6ef",
  "room-salt": "#eaeef0",
  "room-gents": "#ece3d6",
} as const;

export type PaletteColor = keyof typeof PALETTE;

/** What the other palettes change of the green above. */
const OTHER_PALETTES: Record<Exclude<Palette, "green">, Partial<Record<PaletteColor, string>>> = {
  blue: {
    ink: "#212933",
    muted: "#5f6873",
    soft: "#f0f5fa",
    "line-dark": "#d0d8e4",
    forest: "#203652",
    sidebar: "#203652",
    lime: "#bee3fc",
    leaf: "#608dbb",
    "room-floor": "#fafcfe",
    "room-chair-line": "#a8b4c2",
    "room-item": "#eaf0f7",
    "room-item-line": "#b5c0cf",
    "room-stage": "#dfe6f0",
  },
  red: {
    ink: "#312526",
    muted: "#706464",
    soft: "#f9f3f3",
    "line-dark": "#e2d4d5",
    forest: "#5e2027",
    sidebar: "#5e2027",
    lime: "#ffd5cd",
    leaf: "#b97783",
    "room-floor": "#fefbfb",
    "room-chair-line": "#c0afaf",
    "room-item": "#f6eded",
    "room-item-line": "#ccbbbc",
    "room-stage": "#eee3e3",
  },
  orange: {
    ink: "#312520",
    muted: "#71645e",
    soft: "#faf3f0",
    "line-dark": "#e3d5ce",
    forest: "#6f3719",
    sidebar: "#6f3719",
    lime: "#ffd7b0",
    leaf: "#bc7a45",
    "room-floor": "#fffbf9",
    "room-chair-line": "#c1afa7",
    "room-item": "#f6ede9",
    "room-item-line": "#cdbcb3",
    "room-stage": "#efe3de",
  },
};

/** The light colours of a palette. */
export function paletteColors(palette: Palette): Record<PaletteColor, string> {
  return palette === "green" ? PALETTE : { ...PALETTE, ...OTHER_PALETTES[palette] };
}

/** The browser bars' colour on a light and on a dark device: `sidebar` in each palette. */
export const THEME_COLORS: Record<Palette, { light: string; dark: string }> = {
  green: { light: "#203a2f", dark: "#17211c" },
  blue: { light: "#203652", dark: "#161f2c" },
  red: { light: "#5e2027", dark: "#331619" },
  orange: { light: "#6f3719", dark: "#31190c" },
};
