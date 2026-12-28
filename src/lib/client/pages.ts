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
