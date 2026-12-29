import { t } from "@/shared/i18n";

/** A form's button: it says "Saving..." while the form is on its way. */
export function SaveButton({
  saving,
  disabled = false,
  label,
}: {
  saving: boolean;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button className="button button-primary" type="submit" disabled={saving || disabled} aria-busy={saving}>
      {saving ? t("Saving...") : label}
    </button>
  );
}
