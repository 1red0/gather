/** Search in lists and pickers: ignores case, diacritics (ș, ț, ă, â, î) and word order. */

/** Lower case without diacritics, so "stefan" finds "Ștefan". */
export function foldText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const wordsOf = (query: string) => foldText(query).split(" ").filter(Boolean);

/** Whether the text has every word of the query, in any order. An empty query matches everything. */
export function matchesSearch(text: string, query: string): boolean {
  const folded = foldText(text);
  return wordsOf(query).every((word) => folded.includes(word));
}

/**
 * The guests whose name contains every word of the query, best matches first:
 * names that start with the query, then names where each word starts a name
 * part, then any other match. Ties are sorted by name. An empty query lists
 * everyone by name.
 */
export function searchGuests<T extends object>(guests: readonly T[], query: string): T[] {
  const words = wordsOf(query);
  const nameOf = (guest: T) => String((guest as { name?: unknown }).name ?? "");
  const byName = (a: T, b: T) => nameOf(a).localeCompare(nameOf(b), "ro");
  if (!words.length) return [...guests].sort(byName);

  const folded = foldText(query);
  const scored: Array<{ guest: T; rank: number }> = [];
  for (const guest of guests) {
    const name = foldText(nameOf(guest));
    if (!words.every((word) => name.includes(word))) continue;
    const parts = name.split(" ");
    const rank = name.startsWith(folded)
      ? 0
      : words.every((word) => parts.some((part) => part.startsWith(word)))
        ? 1
        : 2;
    scored.push({ guest, rank });
  }
  return scored.sort((a, b) => a.rank - b.rank || byName(a.guest, b.guest)).map(({ guest }) => guest);
}
