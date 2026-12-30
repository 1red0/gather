"use client";

import { useRef, type SubmitEvent } from "react";

import { useFileEditing } from "@/features/attachments/hooks/useFileEditing";
import { AttachmentList } from "@/features/attachments/ui/AttachmentList";
import { api, type ApiRecord } from "@/shared/client/api";
import { plainText } from "@/shared/client/format";
import type { Attachment } from "@/shared/domain/attachments";
import { useAction } from "@/shared/hooks/useAction";
import { t } from "@/shared/i18n";
import { ViewOnlyFields } from "@/shared/ui/ViewOnly";

import { saveRecord } from "../hooks/save-record";
import { useAddOnce } from "../hooks/useAddOnce";
import { useEditorDialog } from "../hooks/useEditorDialog";
import { useRecordForm } from "../hooks/useRecordForm";
import { shownField } from "../model/editor/form-rules";
import { fieldsOf } from "../model/editor/form-state";
import type { GuestFacts } from "../model/editor/pairing";
import type { ResourceConfig } from "../model/resource-config";
import { paidTableOf } from "../model/resources";
import { EditorActions } from "./editor/EditorActions";
import { EditorField } from "./editor/EditorField";
import { PartnerSection } from "./editor/PartnerSection";

interface RecordEditorProps {
  config: ResourceConfig;
  record: ApiRecord | null;
  /** The records currently listed, used for pairing and unique table types. */
  records: ApiRecord[];
  /** Guests who replied yes, for a venue's real drinks price per person. */
  confirmedGuests?: number;
  /** Show the record's details without letting them be changed (view-only accounts). */
  readOnly?: boolean;
  onClose: () => void;
  onSaved: (message: string, isError?: boolean) => void | Promise<void>;
  /** Receipts of every expense, and what to call when this form changed them. */
  files?: Attachment[];
  onFilesChanged?: () => void;
}

function titleOf({ config: { phrases }, record, readOnly }: RecordEditorProps): string {
  if (readOnly) return plainText(record?.name ?? record?.title) || phrases.details;
  return record ? phrases.edit : phrases.add;
}

/** The message a guest left. It is kept on the one who holds the link; their plus-one sees it too. */
function GuestMessage({ guest, partner }: GuestFacts) {
  const message = guest?.rsvp_message ?? partner?.rsvp_message;
  if (!message) return null;
  return (
    <div className="form-field is-wide">
      <span>{t("Their message")}</span>
      <blockquote className="guest-message-full">{message}</blockquote>
      <small className="field-hint">{t("Left with their RSVP answer. Only they can change it, on their link.")}</small>
    </div>
  );
}

const confirmUnlink = (a: string, b: string) =>
  window.confirm(t("Unlink {a} and {b}? Both stay on the guest list as separate guests.", { a, b }));

/** The dialog that adds, changes or shows one record of a list. */
export function RecordEditor(props: RecordEditorProps) {
  const { config, record, records, confirmedGuests = 0, readOnly = false, onClose, onSaved } = props;
  const { busy: saving, error, setError, run } = useAction();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialog = useEditorDialog(dialogRef, setError);
  const editor = useRecordForm({ config, record, records });
  const { form, rules, subject, facts } = editor;
  const addOnce = useAddOnce();
  const files = useFileEditing({
    table: paidTableOf(config.key),
    itemId: record?.id ?? null,
    files: props.files ?? [],
    onChanged: () => props.onFilesChanged?.(),
    onWaiting: dialog.markDirty,
  });

  async function save() {
    const saved = await saveRecord(subject, editor, addOnce);
    if (!saved)
      return onSaved(t("It was saved the first time, without your last changes. Open it again to make them."), true);
    const failed = await files.sendWaiting(saved, form.payments);
    if (failed.length === 0) return onSaved(record ? config.phrases.updated : config.phrases.added);
    // The record itself is saved: saving again would add it twice, so close and say what is missing.
    const names = failed.join(", ");
    return onSaved(
      t("Saved, but these files could not be added: {names}. Open it again to add them.", { names }),
      true,
    );
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!readOnly && !dialog.hasWrongFields(event.currentTarget)) await run(save, t("Could not save these details."));
  }

  async function unlinkPartner() {
    const { guest, partner } = facts;
    if (!guest || !partner || !confirmUnlink(guest.name, partner.name)) return;
    await run(async () => {
      await api(`/api/v1/guests/${guest.id}/partner`, { method: "DELETE" });
      await onSaved(t("Guest pairing removed."));
    }, t("Could not unlink these guests."));
  }

  const fields = fieldsOf(subject)
    .filter((field) => !rules.hidden.includes(field.name))
    .map((field) => shownField(field, form.values, rules));
  return (
    <dialog
      ref={dialogRef}
      className="editor-dialog"
      aria-labelledby="dialog-title"
      onClose={onClose}
      {...dialog.dialogProps}
    >
      <form onSubmit={submit} {...dialog.formProps}>
        <div className="dialog-heading">
          <div>
            <p className="eyebrow">{config.phrases.details}</p>
            <h2 id="dialog-title">{titleOf(props)}</h2>
          </div>
          <button
            className="icon-button"
            type="button"
            aria-label={t("Close dialog")}
            title={t("Close")}
            onClick={dialog.dismiss}
          >
            ×
          </button>
        </div>

        {/* View-only accounts see every field, locked but still copyable. */}
        <ViewOnlyFields viewOnly={readOnly}>
          <div className="form-grid">
            <GuestMessage {...facts} />
            {fields.map((field) => (
              <EditorField
                // Made anew when it stops being required, so it doesn't stay marked in red.
                key={`${field.name}${field.required ? " *" : ""}`}
                {...editor}
                field={field}
                files={files}
                confirmedGuests={confirmedGuests}
              />
            ))}
            <AttachmentList editing={files} label={t("Files")} />
            <PartnerSection {...editor} onUnlink={unlinkPartner} />
          </div>
        </ViewOnlyFields>

        <EditorActions
          readOnly={readOnly}
          asking={dialog.askedToDiscard}
          error={error}
          saving={saving}
          notYet={files.preparing}
          saveLabel={record ? t("Save changes") : t("Save details")}
          onClose={dialog.close}
          onKeepEditing={dialog.keepEditing}
        />
      </form>
    </dialog>
  );
}
