export interface ListPage<T> {
  items: T[];
  /** The page shown, from 1: the last one when the list got shorter than the page asked for. */
  page: number;
  pages: number;
  /** Position of the first and last item shown, from 1. */
  from: number;
  to: number;
}

/** One page of a list, `size` items long. */
export function pageOf<T>(list: readonly T[], page: number, size: number): ListPage<T> {
  const pages = Math.max(1, Math.ceil(list.length / size));
  const shown = Math.min(Math.max(1, page), pages);
  const start = (shown - 1) * size;
  const items = list.slice(start, start + size);
  return { items, page: shown, pages, from: items.length ? start + 1 : 0, to: start + items.length };
}

/** The page that a record is on, from 1. */
export const pageWith = (list: ReadonlyArray<{ id: number }>, id: number, size: number): number =>
  Math.floor(
    Math.max(
      0,
      list.findIndex((item) => item.id === id),
    ) / size,
  ) + 1;

/**
 * The page numbers to offer: all of them up to seven, otherwise the first, the
 * last and those around the current page. Null marks the pages left out. Always
 * seven places for a longer list, so the buttons stay put while paging.
 */
export function pageNumbers(page: number, pages: number): Array<number | null> {
  const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => from + index);
  if (pages <= 7) return range(1, pages);
  if (page <= 4) return [...range(1, 5), null, pages];
  if (page >= pages - 3) return [1, null, ...range(pages - 4, pages)];
  return [1, null, page - 1, page, page + 1, null, pages];
}
