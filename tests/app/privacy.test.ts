/**
 * The privacy notice lists everything the app keeps in a visitor's browser.
 * When this fails, the notice is out of date: see "Privacy notice" in AGENTS.md.
 */
import fs from "node:fs";
import path from "node:path";

import { expect, it } from "vitest";

import { ro } from "@/shared/i18n/ro";
import { itemAt } from "@/shared/item-at";

const src = path.resolve(import.meta.dirname, "../../src");
const NOTICE = "PrivacyNotice.tsx";

it("names every cookie and browser storage key in the privacy notice, in both languages", () => {
  const files = fs
    .readdirSync(src, { recursive: true, encoding: "utf8" })
    .filter((name) => /\.tsx?$/.test(name) && !name.endsWith("ro.ts") && !name.endsWith(NOTICE));
  const keys = new Set(
    files.flatMap((name) =>
      [...fs.readFileSync(path.join(src, name), "utf8").matchAll(/"(gather[._]\w+)"/g)].map((match) =>
        itemAt(match, 1),
      ),
    ),
  );
  expect(keys).toContain("gather_session");
  expect(keys).toContain("gather.lang");

  const notice = fs.readFileSync(path.join(src, "features/privacy/ui", NOTICE), "utf8");
  const romanian = Object.values(ro).join("\n");
  expect([...keys].filter((key) => !notice.includes(key) || !romanian.includes(key))).toEqual([]);
});
