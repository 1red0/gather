import { t } from "@/shared/i18n";

/** What went wrong, next to what it is about; nothing while all is well. `onRetry` offers to load it once more. */
export function ErrorMessage({ error, onRetry }: { error: string | null; onRetry?: (() => void) | undefined }) {
  if (!error) return null;
  return (
    <p className="form-error" role="alert">
      {error}
      {onRetry && (
        <>
          {" "}
          <button className="link-button" type="button" onClick={onRetry}>
            {t("Try again")}
          </button>
        </>
      )}
    </p>
  );
}
