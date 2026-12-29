/**
 * Every colour comes from a token, so the dark theme and other palettes only
 * have to change token values. The tokens live in three places that must
 * agree: globals.css (light, then dark), src/shared/appearance/palette.ts (PDFs, theme
 * colour) and the design system's tokens.json. Each palette has a light and a
 * dark set of its own.
 */
import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { PALETTES, type Palette } from "@/shared/domain/enums";
import { paletteColors, THEME_COLORS } from "@/shared/appearance/palette";

const root = path.resolve(import.meta.dirname, "../..");
const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");
const withoutComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "");

const css = withoutComments(read("src/app/globals.css"));
const rootStart = css.indexOf(":root {");
const rootEnd = css.indexOf("\n}", rootStart);
const rootBlock = css.slice(rootStart, rootEnd);
const darkStart = css.indexOf("@media screen {");
const darkEnd = css.indexOf("\n}", darkStart);
/** Everything a screen uses: not the token blocks (the palettes' stand between :root and dark), nor paper printing (always black on white). */
const rules = (css.slice(0, rootStart) + css.slice(darkEnd)).replace(/@media print \{[\s\S]*?\n\}/, "");

/** The app's plants: vines, and numbers that grow. */
const plants = withoutComments(read("src/shared/appearance/plants.css"));

/** The RSVP invitations' own stylesheet; its #000 and #fff are masks (what shows and what doesn't), not colours. */
const invitation = withoutComments(read("src/features/rsvp/ui/invitation.css")).replace(
  /(?:\bmask: |stroke: #fff)[^;]*;/g,
  "",
);

const HEX = /#[0-9a-f]{3,8}\b/gi;
const FUNCTION = /\b(?:rgb|hsl|hwb|lab|lch|oklab|oklch)a?\(/gi;
const NAMED = /(?<=[:\s,(])(?:white|black|red|green|blue|gr[ae]y|orange|yellow|purple|pink|brown)(?=[\s;,)])/gi;

const colours = (block: string) =>
  new Map([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]+);/gi)].map((match) => [match[1], match[2].toLowerCase()]));
type Mode = "light" | "dark";
/** The colours of the token block with exactly this selector. */
function tokenBlock(selector: string): Map<string, string> {
  const start = css.indexOf(`${selector} {`);
  expect(start, `no ${selector} block in globals.css`).toBeGreaterThan(-1);
  return colours(css.slice(start, css.indexOf("}", start)));
}

/** What a page shows: the blocks that apply, each on top of the ones before it. */
function shown(palette: Palette, mode: Mode): Map<string, string> {
  const picked = palette === "green" ? [] : [tokenBlock(`:root[data-palette="${palette}"]`)];
  const dark = mode === "light" ? [] : [tokenBlock(':root[data-theme="dark"]')];
  const both =
    palette === "green" || mode === "light" ? [] : [tokenBlock(`:root[data-palette="${palette}"][data-theme="dark"]`)];
  return new Map([colours(rootBlock), ...picked, ...dark, ...both].flatMap((block) => [...block]));
}

const THEMES = PALETTES.flatMap((palette) => (["light", "dark"] as const).map((mode) => ({ palette, mode })));
/** A theme's id in tokens.json: "light" and "dark" are green's. */
function themeId(palette: Palette, mode: Mode): string {
  if (palette === "green") return mode;
  return mode === "light" ? palette : `${palette}-dark`;
}

interface Token {
  name: string;
  value: Record<string, string> & { light: string };
}
const tokens = JSON.parse(read("docs/design-system/tokens.json")).color.tokens as Token[];

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const file = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return sourceFiles(file);
    return /\.tsx?$/.test(entry.name) ? [file] : [];
  });
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const channel = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(one: string, other: string): number {
  const [light, dark] = [luminance(one), luminance(other)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

describe("colour tokens", () => {
  it("are the only colours in the stylesheet", () => {
    const found = [HEX, FUNCTION, NAMED].flatMap((pattern) => `${rules}${invitation}${plants}`.match(pattern) ?? []);
    expect(found, "use a token from the top of globals.css, or add one there and to tokens.json").toEqual([]);
  });

  it("are the only colours in the components and the PDFs", () => {
    const found = sourceFiles("src")
      .filter((file) => file !== "src/shared/appearance/palette.ts")
      .flatMap((file) =>
        (read(file).match(/(["'`])(?:#(?:[0-9a-f]{6}|[0-9a-f]{3})|rgba?\([^)]*\))\1/gi) ?? []).map(
          (colour) => `${file}: ${colour}`,
        ),
      );
    expect(found, "use a class with a token, or PALETTE in src/shared/appearance/palette.ts").toEqual([]);
  });

  it("all exist when a rule uses them", () => {
    const defined = new Set([...css.matchAll(/--([\w-]+)\s*:/g)].map((match) => match[1]));
    // Set by the components on the bars themselves.
    defined.add("bar-width");
    // Set by the invitation's drawings on each piece, or by its own stylesheet.
    for (const name of ["d", "t", "r", "in", "hat", "sway", "size", "wash-art", "font-script", "font-pen"])
      defined.add(name);
    for (const match of invitation.matchAll(/--([\w-]+)\s*:/g)) defined.add(match[1]);
    // Set by the plants on each leaf, or by their own stylesheet.
    defined.add("h");
    for (const match of plants.matchAll(/--([\w-]+)\s*:/g)) defined.add(match[1]);
    const missing = [...`${css}${invitation}${plants}`.matchAll(/var\(--([\w-]+)/g)]
      .map((match) => match[1])
      .filter((name) => !defined.has(name));
    expect(missing).toEqual([]);
  });

  it.each(THEMES)(
    "have the same values in the stylesheet, the design system and the PDFs ($palette, $mode)",
    ({ palette, mode }) => {
      const page = shown(palette, mode);
      // A value the design system leaves out is the light green theme's.
      expect(
        Object.fromEntries(
          tokens.map((token) => [token.name, token.value[themeId(palette, mode)] ?? token.value.light]),
        ),
      ).toEqual(Object.fromEntries(page));
      expect(THEME_COLORS[palette][mode]).toBe(page.get("sidebar"));
      if (mode === "light")
        for (const [name, value] of Object.entries(paletteColors(palette))) expect(value, name).toBe(page.get(name));
    },
  );

  it("that carry a meaning stay the same in every palette", () => {
    const fixed =
      /^(?:danger|over-line|warning|tint|sent|replied|menu|table-(?:red|blue)|coral|gold|invite|plum|room-(?:clash|can-seat|drop))/;
    for (const { palette, mode } of THEMES) {
      const page = shown(palette, mode);
      const green = shown("green", mode);
      expect(
        [...page].filter(([name, value]) => fixed.test(name) && value !== green.get(name)),
        `${palette}, ${mode}`,
      ).toEqual([]);
    }
  });

  it.each(THEMES)("keep text readable (WCAG AA) in $palette, $mode", ({ palette, mode }) => {
    const values = shown(palette, mode);

    // The mark in the empty-state disc is a drawing, not text.
    const inks = tokens.filter((token) => token.name !== "wash" && values.has(`${token.name}-ink`));
    const pairs: Array<[text: string, ground: string]> = [
      ...["ink", "text", "muted", "faint", "eyebrow"].flatMap((text) =>
        ["paper", "surface", "surface-hover", "soft"].map((ground): [string, string] => [text, ground]),
      ),
      ...["link", "forest-ink", "danger", "danger-muted", "warning-ink"].map((text): [string, string] => [
        text,
        "surface",
      ]),
      // forest-ink is forest itself in light, which is a ground only.
      ...inks
        .filter((token) => token.name !== "forest")
        .map((token): [string, string] => [`${token.name}-ink`, token.name]),
      ["danger", "danger-soft"],
      ["danger-muted", "tint-red"],
      ["muted", "soft-strong"],
      ["muted", "segment-tabs"],
      ["muted", "selected"],
      ["muted", "selected-strong"],
      ["table-red", "table-red-soft"],
      ["table-blue", "table-blue-soft"],
      // The count on a full table, in the cards and in the room plan.
      ...["surface", "table-red-soft", "table-blue-soft"].map((ground): [string, string] => ["tint-green-ink", ground]),
      ["on-forest", "forest"],
      ["on-forest-muted", "forest"],
      ["on-forest", "danger-fill"],
      ["sidebar-text", "sidebar"],
      ["sidebar-heading", "sidebar"],
      ["forest", "lime"],
      ["invite-plum", "invite-paper"],
      ["plum", "surface"],
      ["plum", "paper"],
      ["invite-text", "invite-paper"],
      ["invite-text", "invite-desk"],
      ["invite-pen", "invite-card"],
    ];
    const ratio = (one: string, other: string) => contrast(values.get(one)!, values.get(other)!);
    const low = pairs
      .map(([text, ground]) => ({ text, ground, ratio: ratio(text, ground) }))
      .filter((pair) => pair.ratio < 4.5);
    expect(low).toEqual([]);

    // Bars and taken seats are shapes: 3:1 against the card, the page and the track they fill.
    expect(["surface", "paper", "soft-strong"].filter((ground) => ratio("leaf", ground) < 3)).toEqual([]);
  });

  it("never use a fill colour for text", () => {
    const fills = [...rules.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter(
        ([, selector, body]) =>
          /(?:^|[;\s])color:\s*var\(--(?:leaf|coral)\)/.test(body) ||
          (/-(?:count|number)\b/.test(selector) && /fill:\s*var\(--(?:leaf|coral)\)/.test(body)),
      )
      .map(([, selector]) => selector.trim());
    expect(fills).toEqual([]);
  });
});
