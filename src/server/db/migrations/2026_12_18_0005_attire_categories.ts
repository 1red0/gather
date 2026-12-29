/**
 * Attire gets a category (dress, suit, shoes…). Existing items are
 * sorted in by the words in their description; the rest are "other".
 */

import type { AnyDb } from "./ddl";

/**
 * Words (Romanian and English, lower case, without diacritics where they vary)
 * that place an existing attire item in a category, checked in this order.
 */
const ATTIRE_CATEGORY_WORDS: Array<[string, string[]]> = [
  ["alterations", ["croitor", "ajustar", "retus", "alteration", "tailor"]],
  ["jewelry", ["bijuter", "cercei", "colier", "bratar", "brățar", "jewel", "earring", "necklace", "bracelet"]],
  ["shoes", ["pantof", "incaltaminte", "încălțăminte", "sandal", "shoe"]],
  ["dress", ["rochi", "dress", "gown"]],
  ["suit", ["costum", "sacou", "smoching", "suit", "tuxedo"]],
  ["shirt", ["camas", "cămaș", "shirt"]],
  [
    "accessories",
    [
      "voal",
      "papion",
      "cravat",
      "butoni",
      "accesori",
      "veil",
      "bow tie",
      "necktie",
      "cufflink",
      "belt",
      "curea",
      "lenjerie",
      "accessor",
    ],
  ],
];

export async function up(db: AnyDb): Promise<void> {
  await db.schema
    .alterTable("attires")
    .addColumn("attire_category", "text", (col) => col.notNull().defaultTo("other"))
    .execute();
  for (const [category, words] of ATTIRE_CATEGORY_WORDS) {
    await db
      .updateTable("attires")
      .set({ attire_category: category })
      .where("attire_category", "=", "other")
      .where((eb) => eb.or(words.map((word) => eb(eb.fn("lower", ["description"]), "like", `%${word}%`))))
      .execute();
  }
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("attires").dropColumn("attire_category").execute();
}
