/**
 * The app's colours that code needs outside the stylesheet: the PDFs and the
 * browser's theme colour. Named and valued like the variables at the top of
 * globals.css (tests/colour-tokens.test.ts keeps the two equal). PDFs always
 * use these light values, whatever the screen shows.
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

/** The browser bars' colour on a dark device: `sidebar` in the dark theme. */
export const DARK_THEME_COLOR = "#17211c";
