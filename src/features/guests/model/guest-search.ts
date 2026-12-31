/** Finding a guest by name (what counts as the same letters: @/shared/domain/search). */
import { plainText } from "@/shared/client/format";
import { foldText, wordsOf } from "@/shared/domain/search";

/** 0 for a name that starts with the query, 1 when each word starts a part of it, 2 for any other match. */
function rankOf(name: string, query: string, words: string[]): number {
  if (name.startsWith(query)) return 0;
  const parts = name.split(" ");
  return words.every((word) => parts.some((part) => part.startsWith(word))) ? 1 : 2;
}

/**
 * The guests whose name contains every word of the query, best matches first:
 * names that start with the query, then names where each word starts a name
 * part, then any other match. Ties are sorted by name. An empty query lists
 * everyone by name.
 */
export function searchGuests<T extends object>(guests: readonly T[], query: string): T[] {
  const words = wordsOf(query);
  const nameOf = (guest: T) => plainText((guest as { name?: unknown }).name);
  const byName = (a: T, b: T) => nameOf(a).localeCompare(nameOf(b), "ro");
  if (!words.length) return [...guests].sort(byName);

  const folded = foldText(query);
  const scored: Array<{ guest: T; rank: number }> = [];
  for (const guest of guests) {
    const name = foldText(nameOf(guest));
    if (!words.every((word) => name.includes(word))) continue;
    scored.push({ guest, rank: rankOf(name, folded, words) });
  }
  return scored.sort((a, b) => a.rank - b.rank || byName(a.guest, b.guest)).map(({ guest }) => guest);
}
