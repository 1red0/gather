/**
 * Every colour comes from a token, so the dark theme and other palettes only
 * have to change token values. The tokens live in three places that must
 * agree: globals.css (light, then dark), src/lib/palette.ts (PDFs, theme
 * colour) and the design system's tokens.json.
 */
import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { DARK_THEME_COLOR, PALETTE } from "@/lib/palette";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");
const withoutComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "");

const css = withoutComments(read("src/app/globals.css"));
const rootStart = css.indexOf(":root {");
const rootEnd = css.indexOf("\n}", rootStart);
const rootBlock = css.slice(rootStart, rootEnd);
const darkStart = css.indexOf("@media screen {");
const darkEnd = css.indexOf("\n}", darkStart);
const darkBlock = css.slice(darkStart, darkEnd);
/** Everything a screen uses: not the token blocks, nor paper printing (always black on white). */
const rules = (css.slice(0, rootStart) + css.slice(rootEnd, darkStart) + css.slice(darkEnd)).replace(/@media print \{[\s\S]*?\n\}/, "");

const HEX = /#[0-9a-f]{3,8}\b/gi;
const FUNCTION = /\b(?:rgb|hsl|hwb|lab|lch|oklab|oklch)a?\(/gi;
const NAMED = /(?<=[:\s,(])(?:white|black|red|green|blue|gr[ae]y|orange|yellow|purple|pink|brown)(?=[\s;,)])/gi;

const colours = (block: string) => new Map([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]+);/gi)].map((match) => [match[1], match[2].toLowerCase()]));
const cssTokens = colours(rootBlock);
/** What a dark device shows: the light tokens with the dark block's on top. */
const cssDarkTokens = new Map([...cssTokens, ...colours(darkBlock)]);

type Token = { name: string; value: { light: string; dark?: string } };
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
    const found = [HEX, FUNCTION, NAMED].flatMap((pattern) => rules.match(pattern) ?? []);
    expect(found, "use a token from the top of globals.css, or add one there and to tokens.json").toEqual([]);
  });

  it("are the only colours in the components and the PDFs", () => {
    const found = sourceFiles("src")
      .filter((file) => file !== "src/lib/palette.ts")
      .flatMap((file) => (read(file).match(/(["'`])(?:#(?:[0-9a-f]{6}|[0-9a-f]{3})|rgba?\([^)]*\))\1/gi) ?? []).map((colour) => `${file}: ${colour}`));
    expect(found, "use a class with a token, or PALETTE in src/lib/palette.ts").toEqual([]);
  });

  it("all exist when a rule uses them", () => {
    const defined = new Set([...css.matchAll(/--([\w-]+)\s*:/g)].map((match) => match[1]));
    // Set by the components on the bars themselves.
    defined.add("bar-width");
    const missing = [...css.matchAll(/var\(--([\w-]+)/g)].map((match) => match[1]).filter((name) => !defined.has(name));
    expect(missing).toEqual([]);
  });

  it("have the same values in the stylesheet, the design system and the PDFs", () => {
    expect(Object.fromEntries(tokens.map((token) => [token.name, token.value.light]))).toEqual(Object.fromEntries(cssTokens));
    expect(Object.fromEntries(tokens.map((token) => [token.name, token.value.dark]))).toEqual(Object.fromEntries(cssDarkTokens));
    expect(DARK_THEME_COLOR).toBe(cssDarkTokens.get("sidebar"));
    for (const [name, value] of Object.entries(PALETTE)) expect(value, name).toBe(cssTokens.get(name));
  });

  it.each(["light", "dark"] as const)("keep text readable in the %s theme (WCAG AA)", (theme) => {
    const values = new Map(tokens.map((token) => [token.name, token.value[theme] ?? ""]));
    expect([...values].filter(([, value]) => !value).map(([name]) => name)).toEqual([]);

    // The mark in the empty-state disc is a drawing, not text.
    const inks = tokens.filter((token) => token.name !== "wash" && values.has(`${token.name}-ink`));
    const pairs: Array<[text: string, ground: string]> = [
      ...["ink", "text", "muted", "faint", "eyebrow"].flatMap((text) => ["paper", "surface", "surface-hover", "soft"].map((ground): [string, string] => [text, ground])),
      ...["link", "forest-ink", "danger", "danger-muted", "warning-ink"].map((text): [string, string] => [text, "surface"]),
      // forest-ink is forest itself in light, which is a ground only.
      ...inks.filter((token) => token.name !== "forest").map((token): [string, string] => [`${token.name}-ink`, token.name]),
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
    ];
    const ratio = (one: string, other: string) => contrast(values.get(one)!, values.get(other)!);
    const low = pairs.map(([text, ground]) => ({ text, ground, ratio: ratio(text, ground) })).filter((pair) => pair.ratio < 4.5);
    expect(low).toEqual([]);

    // Bars and taken seats are shapes: 3:1 against the card, the page and the track they fill.
    expect(["surface", "paper", "soft-strong"].filter((ground) => ratio("leaf", ground) < 3)).toEqual([]);
  });

  it("never use a fill colour for text", () => {
    const fills = [...rules.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter(([, selector, body]) => /(?:^|[;\s])color:\s*var\(--(?:leaf|coral)\)/.test(body) || (/-(?:count|number)\b/.test(selector) && /fill:\s*var\(--(?:leaf|coral)\)/.test(body)))
      .map(([, selector]) => selector.trim());
    expect(fills).toEqual([]);
  });
});
