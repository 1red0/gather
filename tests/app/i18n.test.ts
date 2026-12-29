/**
 * Every text shown through t() / tn() has a Romanian translation, and the
 * helpers fill placeholders and Romanian plurals correctly.
 */
import fs from "node:fs";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { tooManyChildren } from "@/shared/domain/enums";
import { setCurrentLang, t, tn, tServer } from "@/shared/i18n";
import { ro, RO_FILES } from "@/shared/i18n/ro";
import { history } from "@/shared/i18n/ro/history";
import { translateSummary } from "@/features/history/model/history-text";

const root = path.resolve(import.meta.dirname, "../..");
const LITERAL = String.raw`"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'`;

function sourceFiles(dir: string): string[] {
  return fs
    .readdirSync(path.join(root, dir), { recursive: true, encoding: "utf8" })
    .filter((name) => /\.tsx?$/.test(name))
    .map((name) => path.join(root, dir, name));
}

function unescape(text: string): string {
  return text.replace(/\\(["'\\])/g, "$1");
}

/** The English texts used as keys in the UI code and the screen configuration. */
function usedKeys(): Set<string> {
  const keys = new Set<string>();
  const literal = (match: RegExpExecArray, index: number) => unescape(match[index] ?? match[index + 1]);
  for (const file of [...sourceFiles("src/features"), ...sourceFiles("src/shared")]) {
    const source = fs.readFileSync(file, "utf8");
    for (const match of source.matchAll(new RegExp(String.raw`\bt\(\s*(?:${LITERAL})`, "g")))
      keys.add(literal(match, 1));
    for (const match of source.matchAll(
      new RegExp(String.raw`\btn\(\s*[^,]+,\s*(?:${LITERAL})\s*,\s*(?:${LITERAL})`, "g"),
    )) {
      keys.add(literal(match, 1));
      keys.add(literal(match, 3));
    }
  }
  // Labels in the screen configuration are translated when it is read.
  const model = path.join(root, "src/features/records/model");
  const lists = fs.readdirSync(path.join(model, "resources")).map((name) => path.join("resources", name));
  const configPart = ["choices.ts", ...lists].map((name) => fs.readFileSync(path.join(model, name), "utf8")).join("\n");
  for (const match of configPart.matchAll(
    /(?:label|title|navLabel|eyebrow|description|filterLabel|hint|add|edit|added|updated|deleted|empty|emptyHint|allFilter|details): "([^"]+)"/g,
  )) {
    keys.add(match[1]);
  }
  for (const match of configPart.matchAll(/\["[a-z_0-9]+", "([^"]+)"\]/g)) keys.add(match[1]);
  return keys;
}

afterEach(() => setCurrentLang("ro"));

describe("translations", () => {
  it("has a Romanian text for every English text in the interface", () => {
    const keys = usedKeys();
    expect(keys.size).toBeGreaterThan(450);
    expect(keys).toContain("Photo + video package");
    expect(keys).toContain("Guest deleted.");
    const missing = [...keys].filter((key) => !(key in ro));
    expect(missing).toEqual([]);
  });

  it("has no text that nothing shows any more, and none twice", () => {
    const code = [...sourceFiles("src")]
      .filter((file) => !file.includes(path.join("i18n", "ro")))
      .map((file) => fs.readFileSync(file, "utf8"))
      .join("\n");
    // Put together in the code: "Venue not found", zod's own message, and a database column's name in the history.
    const composed = (key: string) => key.endsWith(" not found") || key === "Invalid email address" || key in history;
    const shown = (key: string) => [JSON.stringify(key), `'${key}'`, `\`${key}\``].some((text) => code.includes(text));
    expect(Object.keys(ro).filter((key) => !composed(key) && !shown(key))).toEqual([]);
    const keys = Object.values(RO_FILES).flatMap(Object.keys);
    expect(keys.filter((key, index) => keys.indexOf(key) !== index)).toEqual([]);
  });

  it("keeps the same placeholders in both languages", () => {
    const names = (text: string) =>
      [...text.matchAll(/\{(\w+)\}/g)]
        .map((match) => match[1])
        .filter((name) => name !== "de")
        .sort();
    const mismatched = Object.entries(ro).filter(
      ([english, romanian]) => names(english).join() !== names(romanian).join(),
    );
    expect(mismatched).toEqual([]);
  });

  it("fills placeholders and Romanian plurals", () => {
    setCurrentLang("ro");
    expect(t("Table {id}", { id: 3 })).toBe("Masa 3");
    expect(tn(1, "{n} guest", "{n} guests")).toBe("1 invitat");
    expect(tn(5, "{n} guests", "{n} guests")).toBe("5 invitați");
    expect(tn(124, "{n} guest", "{n} guests")).toBe("124 de invitați");
    expect(tn(101, "{n} guest", "{n} guests")).toBe("101 invitați");
    setCurrentLang("en");
    expect(tn(124, "{n} guest", "{n} guests")).toBe("124 guests");
    expect(t("Not in the dictionary")).toBe("Not in the dictionary");
  });

  it("translates messages from the API and history summaries", () => {
    setCurrentLang("ro");
    expect(tServer("Selected table does not exist")).toBe("Masa aleasă nu există");
    expect(tServer("Too many failed attempts. Try again in 12 minutes.")).toBe(
      "Prea multe încercări greșite. Încearcă din nou peste 12 minute.",
    );
    expect(tServer(tooManyChildren(20))).toMatch(/^Numărul de copii ar ajunge la 20, .* cel mult 10\./);
    expect(tServer("Something unexpected")).toBe("Something unexpected");
    expect(translateSummary("Seated Ana and Mihai at table 4")).toBe("Ana și Mihai așezați la masa 4");
    expect(translateSummary('Undid: Edited venue "Hall"')).toBe("Revocat: Modificat: locația „Hall”");
    expect(translateSummary("Deleted table 2 (Family); 3 guests unseated")).toBe(
      "Șters: Masa 2 (Family); 3 invitați scoși de la masă",
    );
    setCurrentLang("en");
    expect(translateSummary("Seated Ana at table 4")).toBe("Seated Ana at table 4");
  });
});

it("shows a receipt's history entry in Romanian, quotes in names included", () => {
  expect(translateSummary('Added file "bon.pdf" to venue "Casa "Lac""')).toBe(
    'Fișier adăugat: „bon.pdf” la locația „Casa "Lac"”',
  );
  expect(translateSummary('Permanently deleted file "bon.pdf" from venue "Lac"')).toBe(
    "Fișier șters definitiv: „bon.pdf” de la locația „Lac”",
  );
  expect(translateSummary('Undid: Removed file "bon.pdf" from other expense "Verighete"')).toContain(
    "Fișier șters: „bon.pdf” de la",
  );
});
