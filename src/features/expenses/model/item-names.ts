import { choiceLabel } from "@/features/records/model/choices";
import type { Attire, Decoration, Entertainment, OtherExpense, PhotoVideo } from "@/shared/domain/records";

/** How the budget calls an item, in the current language. */
export interface ItemName {
  item: string;
  /** The item's own category ("Rings", "Dress"), only when its details stand in for it. */
  subcategory?: string;
}

/** What someone typed about an item and its category; with nothing typed, the category is the name. */
const named = (details: string | null | undefined, category: string, otherwise = category): ItemName =>
  details ? { item: details, subcategory: category } : { item: otherwise };

/** "Dress · Bride", or the details with "Dress" beside them. */
export function attireName(item: Attire): ItemName {
  const category = choiceLabel("attire_category", item.attire_category);
  return named(item.description, category, `${category} · ${choiceLabel("attire_type", item.attire_type)}`);
}

export const decorName = (item: Decoration): ItemName =>
  named(item.name, choiceLabel("decoration_type", item.decoration_type));

export const otherExpenseName = (item: OtherExpense): ItemName =>
  named(item.name, choiceLabel("other_expense_category", item.category));

export const entertainmentName = (item: Entertainment): ItemName => ({
  item: item.description || choiceLabel("entertainment_type", item.type),
});

export const photoVideoName = (item: PhotoVideo): ItemName => ({
  item: item.description || choiceLabel("photo_video_type", item.type),
});
