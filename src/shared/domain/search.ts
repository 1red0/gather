/** Search in lists, pickers and the history: ignores case, diacritics (ș, ț, ă, â, î) and word order. */

/** Lower case without diacritics, so "stefan" finds "Ștefan". */
export function foldText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export const wordsOf = (query: string) => foldText(query).split(" ").filter(Boolean);

/** Whether the text has every word of the query, in any order. An empty query matches everything. */
export function matchesSearch(text: string, query: string): boolean {
  const folded = foldText(text);
  return wordsOf(query).every((word) => folded.includes(word));
}
