import { t } from "@/shared/i18n";

/** The buttons at the bottom of a dialog with a form: Cancel, and the one that sends it. */
export function DialogActions({
  action,
  saving,
  disabled = false,
  danger = false,
  onCancel,
}: {
  /** What the button that sends the form says. */
  action: string;
  saving: boolean;
  disabled?: boolean;
  /** For what can't be taken back. */
  danger?: boolean;
  onCancel: () => void;
}) {
  return (
    <div className="link-dialog-actions">
      <button className="button button-secondary" type="button" onClick={onCancel}>
        {t("Cancel")}
      </button>
      <button
        className={danger ? "button button-secondary discard-button" : "button button-primary"}
        type="submit"
        disabled={saving || disabled}
        aria-busy={saving}
      >
        {action}
      </button>
    </div>
  );
}
