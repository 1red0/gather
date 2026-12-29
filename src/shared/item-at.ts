/**
 * The item at a place in a list (or a part of a match) that is known to be
 * there. When it isn't, that is a mistake in the code: it stops here, with the
 * reason, not further on with an `undefined`.
 */
export function itemAt<Item>(list: readonly Item[], index: number): Exclude<Item, undefined> {
  const item = list[index];
  if (item === undefined) throw new Error(`There is no item ${index} in a list of ${list.length}`);
  return item as Exclude<Item, undefined>;
}
