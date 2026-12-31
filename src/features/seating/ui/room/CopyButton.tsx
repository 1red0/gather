import { t } from "@/shared/i18n";

/** Adds another one like what is selected, beside it. */
export const CopyButton = ({ onCopy }: { onCopy: () => void }) => (
  <button
    className="button button-secondary"
    type="button"
    title="Ctrl+D"
    aria-keyshortcuts="Control+D"
    onClick={onCopy}
  >
    {t("Duplicate")}
  </button>
);
