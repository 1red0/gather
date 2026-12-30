import { t } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";

interface EditorActionsProps {
  readOnly: boolean;
  /** The form was about to close with typing in it. */
  asking: boolean;
  error: string | null;
  /** Who was just added, when the form is ready for the next guest. */
  added: string | null;
  saving: boolean;
  /** Saving would leave something out for now. */
  notYet: boolean;
  saveLabel: string;
  /** Saves, and stays open for the next one. */
  onSaveNext?: ((form: HTMLFormElement) => void) | undefined;
  onClose: () => void;
  onKeepEditing: () => void;
}

export const DiscardQuestion = ({ onClose, onKeepEditing }: Pick<EditorActionsProps, "onClose" | "onKeepEditing">) => (
  <>
    <p className="discard-question" role="alert">
      {t("You have unsaved changes.")}
    </p>
    <button className="button button-quiet discard-button" type="button" onClick={onClose}>
      {t("Discard")}
    </button>
    <button className="button button-primary" type="button" onClick={onKeepEditing}>
      {t("Keep editing")}
    </button>
  </>
);

/** The bar under a form: save or leave it, or what to do with the typing in it. */
export function EditorActions(props: EditorActionsProps) {
  const { readOnly, asking, error, added, saving, notYet, saveLabel, onSaveNext, ...answers } = props;
  const { onClose } = answers;
  if (readOnly)
    return (
      <div className="dialog-actions">
        <button className="button button-primary" type="button" onClick={onClose}>
          {t("Close")}
        </button>
      </div>
    );
  if (asking)
    return (
      <div className="dialog-actions is-asking">
        <DiscardQuestion {...answers} />
      </div>
    );
  return (
    <div className="dialog-actions">
      {/* In the sticky footer, beside Save, so it is seen wherever the form is scrolled. */}
      <ErrorMessage error={error} />
      <p className="next-guest" role="status">
        {!error && added && t("Added to the list: {name}. Who is next?", { name: added })}
      </p>
      <button className="button button-quiet" type="button" onClick={onClose}>
        {t("Cancel")}
      </button>
      {onSaveNext && (
        <button
          className="button button-secondary"
          type="button"
          disabled={saving}
          aria-busy={saving}
          onClick={({ currentTarget: { form } }) => form && onSaveNext(form)}
        >
          {t("Save and add another")}
        </button>
      )}
      <button className="button button-primary" type="submit" disabled={saving || notYet} aria-busy={saving}>
        {saving ? t("Saving...") : saveLabel}
      </button>
    </div>
  );
}
