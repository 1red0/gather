import { t } from "@/shared/i18n";

import { ErrorMessage } from "./ErrorMessage";

/**
 * Stands where a page's data will be: grey placeholder shapes while it loads,
 * so the page keeps its layout instead of jumping when the data arrives, or
 * why it couldn't be loaded, with a way to try again. `variant` picks the
 * shapes that match what is coming: rows of a list, or cards.
 */
export function Loading({
  variant = "rows",
  rows = 5,
  error,
  onRetry,
}: {
  variant?: "rows" | "cards";
  rows?: number;
  error: string | null;
  onRetry?: () => void;
}) {
  if (error) return <ErrorMessage error={error} onRetry={onRetry} />;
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
