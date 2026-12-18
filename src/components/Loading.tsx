import { t } from "@/lib/i18n";

/**
 * Grey placeholder shapes while a page loads: the page keeps its layout
 * instead of jumping when the data arrives. `variant` picks the shapes that
 * match what is coming: rows of a list, or cards.
 */
export function Loading({ variant = "rows", rows = 5 }: { variant?: "rows" | "cards"; rows?: number }) {
  return (
    <div className={`skeleton skeleton-${variant}`} aria-busy="true">
      <span className="visually-hidden">{t("Gathering the details...")}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div className="skeleton-item" key={index} aria-hidden="true" style={{ animationDelay: `${index * 60}ms` }}>
          <span className="skeleton-line is-wide" />
          <span className="skeleton-line" />
        </div>
      ))}
    </div>
  );
}
