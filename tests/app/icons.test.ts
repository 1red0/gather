import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { ATTIRE_ICON, DECOR_ICON, GUEST_ICON, OTHER_EXPENSE_ICON, SERVICE_ICON } from "@/shared/ui/icon-names";
import { CATEGORY_ICON } from "@/features/expenses/ui/CostShares";
import { enumChoices } from "@/features/records/model/choices";

const SRC = path.join(__dirname, "../../src");
const ICONS = path.join(SRC, "shared/ui/icons");
const drawn = new Set(
  readdirSync(ICONS)
    .flatMap((file) => [...readFileSync(path.join(ICONS, file), "utf8").matchAll(/<symbol id="icon-([\w-]+)"/g)])
    .map(([, name]) => name),
);

/** An icon that isn't drawn shows as an empty gap, with no error anywhere. */
describe("icons", () => {
  it("are all drawn where a screen names one", () => {
    const missing = readdirSync(SRC, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".tsx"))
      .flatMap((file) =>
        [
          ...readFileSync(path.join(SRC, file), "utf8").matchAll(
            /<(?:NavIcon|BadgeIcon) name="([^"]+)"|\bicon[=:] ?"([^"]+)"/g,
          ),
        ]
          .flatMap((match) => match.slice(1).filter(Boolean))
          .filter((name) => !drawn.has(name))
          .map((name) => `${file}: ${name}`),
      );
    expect(missing).toEqual([]);
  });

  it("cover every kind of guest, service, attire, decor and other expense", () => {
    const kinds: Array<[Record<string, string>, ReadonlyArray<readonly [string, string]>]> = [
      [GUEST_ICON, enumChoices.guest_type],
      [SERVICE_ICON, [...enumChoices.entertainment_type, ...enumChoices.photo_video_type]],
      [ATTIRE_ICON, enumChoices.attire_category],
      [DECOR_ICON, enumChoices.decoration_type],
      [OTHER_EXPENSE_ICON, enumChoices.other_expense_category],
    ];
    for (const [icons, choices] of kinds) for (const [kind] of choices) expect(icons, kind).toHaveProperty(kind);
    for (const icons of [CATEGORY_ICON, ...kinds.map(([map]) => map)])
      for (const name of Object.values(icons)) expect(drawn, name).toContain(name);
  });
});
