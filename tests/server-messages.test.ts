/** What the server refuses is said in Romanian: every error the app can show, whichever file it comes from. */
import fs from "node:fs";
import path from "node:path";

import { afterEach, beforeEach, expect, it } from "vitest";

import { setCurrentLang, tServer } from "@/lib/i18n";

const lib = path.resolve(import.meta.dirname, "../src/lib");
const read = (folder: string) =>
  fs
    .readdirSync(path.join(lib, folder), { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".ts"))
    .map((file) => fs.readFileSync(path.join(lib, folder, file), "utf8"));
const sources = ["services", "auth", "domain", "db"].flatMap(read);

/** For whoever calls the API or runs a script: no screen can cause them. */
const NEVER_ON_SCREEN = new Set([
  "partner_id is assigned automatically",
  "plus_one must be true exactly when partner details are provided",
  "partner_id must be null when plus_one is false",
  "There is no wedding yet: sign in to the app and create one",
  "Give one menu for each child",
]);

beforeEach(() => setCurrentLang("ro"));
afterEach(() => setCurrentLang("ro"));

const untranslated = (messages: string[]) =>
  [...new Set(messages)].filter((message) => !NEVER_ON_SCREEN.has(message) && tServer(message) === message);

it("has a Romanian text for each refusal the services write out", () => {
  const messages = sources.flatMap((source) =>
    [...source.matchAll(/new HttpError\(\s*\d+,\s*"((?:[^"\\]|\\.)*)"/g)].map((match) => match[1]),
  );
  expect(messages.length).toBeGreaterThan(60);
  expect(untranslated(messages)).toEqual([]);
});

it("has one for each rule of a field", () => {
  const messages = sources.flatMap((source) =>
    [
      ...source.matchAll(/(?:\.(?:min|max|positive|regex)\([^"\n]*|refine\([^\n]*|^\s*\}, |message: )"([A-Z][^"]+)"/gm),
    ].map((match) => match[1]),
  );
  expect(messages).toContain("Must not be empty");
  expect(untranslated(messages)).toEqual([]);
});

it("names what was not found in good Romanian", () => {
  const labels = sources.flatMap((source) =>
    [...source.matchAll(/(?:notFound\(|^ {2}label: )"([^"]+)"/gm)].map((match) => match[1]),
  );
  expect(labels).toContain("Venue");
  const said = [...new Set(labels)].map((label) => tServer(`${label} not found`));
  expect(said.filter((text) => !/^\p{Lu}.* nu a fost găsită?$/u.test(text))).toEqual([]);
  expect(tServer("Venue not found")).toBe("Locația nu a fost găsită");
});

it("says each problem once when several fields are refused", () => {
  expect(tServer("name: Must not be empty; capacity: Too small: expected number to be >=0")).toBe(
    "Câmpul nu poate fi gol; Numărul trebuie să fie cel puțin 0",
  );
  expect(tServer("contact_email: Invalid email address")).toBe("Adresa de email nu este corectă");
  expect(
    tServer(
      'name: Must not be empty; notes: Must not be empty; menu_type: Invalid option: expected one of "standard"|"vegetarian"',
    ),
  ).toBe("Câmpul nu poate fi gol; O valoare nu este corectă");
  // Half in English would be worse than what the server said.
  expect(tServer("name: Must not be empty; something new")).toBe("name: Must not be empty; something new");
});
