/** What the server refuses is said in Romanian: every reason has a code, and every code a text. */
import fs from "node:fs";
import path from "node:path";

import { afterEach, beforeEach, expect, it } from "vitest";
import { z } from "zod";

import { errorResponse } from "@/server/http";
import { refusedAnswer } from "@/shared/client/api";
import { errorText, refusalText } from "@/shared/client/error-text";
import { REFUSALS, type RefusalCode } from "@/shared/domain/refusals";
import { optionalCount, optionalEmail, optionalNotes, requiredText } from "@/shared/domain/schemas/fields";
import { tableCreateSchema } from "@/shared/domain/schemas/tables";
import { setCurrentLang } from "@/shared/i18n";
import { ro } from "@/shared/i18n/ro";

const src = path.resolve(import.meta.dirname, "../../src");
const sources = fs
  .readdirSync(src, { recursive: true, encoding: "utf8" })
  .filter(
    (file) =>
      /^(server|app\/api|shared\/domain|features\/[^/]+\/server)\/.*\.ts$/.test(file) && !file.includes("openapi"),
  )
  .map((file) => fs.readFileSync(path.join(src, file), "utf8"));

/** For whoever calls the API or runs a script: no screen can cause them. */
const NEVER_ON_SCREEN = [
  "Only the app's own pages report here",
  "Provide either an existing partner guest ID or new partner details",
  "There is no wedding yet: sign in to the app and create one",
  "date must be a day like 2026-12-31",
  "partner_id is assigned automatically",
  "partner_id must be null when plus_one is false",
  "plus_one must be true exactly when partner details are provided",
];

beforeEach(() => setCurrentLang("ro"));
afterEach(() => setCurrentLang("ro"));

/** What a screen says after the server refuses `value`. */
async function saidAbout(schema: z.ZodType, value: unknown) {
  const response = errorResponse(schema.safeParse(value).error);
  return errorText(refusedAnswer(response.status, await response.json()));
}

it("has a Romanian text for each code", () => {
  expect(Object.values(REFUSALS).filter((text) => !ro[text])).toEqual([]);
});

it("fills the same values into both languages", () => {
  const names = (text: string) => [...text.matchAll(/\{(?!de\})(\w+)\}/g)].map((match) => match[1]).sort();
  expect(Object.values(REFUSALS).filter((text) => String(names(text)) !== String(names(ro[text] ?? "")))).toEqual([]);
});

it("uses every code", () => {
  const all = [...sources, fs.readFileSync(path.join(src, "features/demo/model/store.ts"), "utf8")].join("\n");
  const unused = Object.keys(REFUSALS).filter((code) => !new RegExp(`"${code}"|REFUSALS\\.${code}\\b`).test(all));
  expect(unused).toEqual([]);
});

it("writes a sentence without a code only where no screen can cause it", () => {
  const written = sources.flatMap((source) =>
    [
      ...source.matchAll(
        /(?:new HttpError\(\s*\d+,\s*|\.(?:min|max|positive|regex)\([^"\n]*|refine\([^\n]*|^\s*\}, |^ {4}|message: )"([^"\n]+ [^"\n]+)"(?:,?\s*\)|,\n {2}\)| \})/gm,
      ),
    ].map((match) => match[1]),
  );
  expect([...new Set(written)].sort()).toEqual(NEVER_ON_SCREEN);
});

it("names what was not found in good Romanian", () => {
  const codes = (Object.keys(REFUSALS) as RefusalCode[]).filter(
    (code) => code.endsWith("NotFound") && code !== "guestsNotFound",
  );
  expect(codes).toContain("venueNotFound");
  const said = codes.map((code) => refusalText({ code }));
  expect(said.filter((text) => !/^\p{Lu}.* nu a fost găsită?$/u.test(text))).toEqual([]);
});

it("translates a value too, when it is a word of the app", () => {
  expect(refusalText({ code: "onlyOneOfType", values: { type: "bride" } })).toBe(
    "Se poate adăuga o singură dată: mireasă",
  );
  expect(refusalText({ code: "tooManyTries", values: { minutes: 12 } })).toBe(
    "Prea multe încercări greșite. Încearcă din nou peste 12 minute.",
  );
});

it("says each problem once when several fields are refused", async () => {
  const record = z.strictObject({
    name: requiredText,
    notes: optionalNotes,
    capacity: optionalCount,
    contact_email: optionalEmail,
    menu_type: z.enum(["standard", "vegetarian"]).optional(),
  });
  expect(await saidAbout(record, { name: "", capacity: -1 })).toBe(
    "Câmpul nu poate fi gol; Numărul trebuie să fie cel puțin 0",
  );
  expect(await saidAbout(record, { name: "Sala", contact_email: "x" })).toBe("Adresa de email nu este corectă");
  expect(await saidAbout(record, { name: "Sala", notes: "x".repeat(5001) })).toBe(
    "Textul poate avea cel mult 5000 de caractere",
  );
  expect(await saidAbout(z.array(record), [{ name: "" }, { name: "", menu_type: "soup" }])).toBe(
    "Câmpul nu poate fi gol; O valoare nu este corectă",
  );
});

it("keeps the values of a rule the app words itself", async () => {
  const response = errorResponse(tableCreateSchema.safeParse({ table_number: 3, capacity: 90 }).error);
  expect((await response.json()).refusals).toContainEqual({
    code: "seatsRange",
    values: { least: "2", most: "15" },
    field: "capacity",
  });
});
