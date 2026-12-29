"use client";

import { pageNumbers, type ListPage } from "@/shared/client/pages";
import { t } from "@/shared/i18n";

/** Under a list shown in pages: first, previous, the page numbers, next, last, and the whole list at once (then only the way back to pages). */
export function ListPages({
  list,
  total,
  size,
  onPick,
  onToggleAll,
}: {
  list: ListPage<unknown>;
  total: number;
  /** How many a page holds. */
  size: number;
  onPick: (page: number) => void;
  onToggleAll: () => void;
}) {
  const { page, pages, from, to } = list;
  const arrow = (sign: string, label: string, target: number) => (
    <button
      className="page-button"
      type="button"
      aria-label={label}
      title={label}
      disabled={target < 1 || target > pages || target === page}
      onClick={() => onPick(target)}
    >
      <span aria-hidden="true">{sign}</span>
    </button>
  );
  if (pages === 1) {
    return (
      <nav className="list-pages is-all" aria-label={t("List pages")}>
        <button className="button button-secondary" type="button" onClick={onToggleAll}>
          {t("Show {n} per page", { n: size })}
        </button>
      </nav>
    );
  }
  return (
    <nav className="list-pages" aria-label={t("List pages")}>
      <div className="page-arrows">
        {arrow("«", t("First page"), 1)}
        {arrow("‹", t("Previous page"), page - 1)}
      </div>
      <ol className="page-numbers">
        {pageNumbers(page, pages).map((number, index) => (
          <li key={index}>
            {number === null ? (
              <span className="page-gap" aria-hidden="true">
                …
              </span>
            ) : (
              <button
                className="page-button"
                type="button"
                aria-label={t("Page {n}", { n: number })}
                aria-current={number === page ? "page" : undefined}
                onClick={() => onPick(number)}
              >
                {number}
              </button>
            )}
          </li>
        ))}
      </ol>
      <div className="page-arrows">
        {arrow("›", t("Next page"), page + 1)}
        {arrow("»", t("Last page"), pages)}
      </div>
      <button className="button button-secondary" type="button" onClick={onToggleAll}>
        {t("Show all")}
      </button>
      <p aria-live="polite">
        <span className="visually-hidden">{t("Page {n} of {total}", { n: page, total: pages })}, </span>
        {t("{from}–{to} of {total}", { from, to, total })}
      </p>
    </nav>
  );
}
