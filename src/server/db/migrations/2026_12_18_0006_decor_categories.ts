/**
 * Decor gets more categories (candles, linens, arches, signs) and its name
 * becomes optional. Existing "other" items are sorted in by the words in
 * their name or description; undoing puts the new categories back to "other".
 */

import type { AnyDb } from "./ddl";

/** Words that place an existing "other" decor item in one of the new categories, checked in this order. */
const DECOR_CATEGORY_WORDS: Array<[string, string[]]> = [
  ["candles", ["lumanar", "lumânăr", "candel", "candle", "felinar", "lantern"]],
  [
    "backdrop",
    ["arcad", "panou", "fundal", "photo corner", "photocorner", "colt foto", "colț foto", "backdrop", "arch"],
  ],
  [
    "signage",
    [
      "placut",
      "plăcuț",
      "numere de masa",
      "numere de masă",
      "numar de masa",
      "număr de masă",
      "plan de asezare",
      "plan de așezare",
      "semn",
      "signs",
      "signage",
      "table number",
      "seating chart",
    ],
  ],
  [
    "textiles",
    [
      "fata de masa",
      "fețe de masă",
      "fete de masa",
      "fata de masă",
      "huse",
      "servet",
      "șervet",
      "naproan",
      "voal",
      "textil",
      "linen",
      "napkin",
      "tablecloth",
      "table runner",
      "chair cover",
    ],
  ],
];

export async function up(db: AnyDb): Promise<void> {
  for (const [category, words] of DECOR_CATEGORY_WORDS) {
    await db
      .updateTable("decorations")
      .set({ decoration_type: category })
      .where("decoration_type", "=", "other")
      .where((eb) =>
        eb.or(
          words.flatMap((word) => [
            eb(eb.fn("lower", ["name"]), "like", `%${word}%`),
            eb(eb.fn("lower", ["description"]), "like", `%${word}%`),
          ]),
        ),
      )
      .execute();
  }
}

export async function down(db: AnyDb): Promise<void> {
  await db
    .updateTable("decorations")
    .set({ decoration_type: "other" })
    .where(
      "decoration_type",
      "in",
      DECOR_CATEGORY_WORDS.map(([category]) => category),
    )
    .execute();
}
