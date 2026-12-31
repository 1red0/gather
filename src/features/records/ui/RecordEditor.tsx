"use client";

import { useRef, type SubmitEvent, type SyntheticEvent } from "react";

import { useFileEditing } from "@/features/attachments/hooks/useFileEditing";
import { AttachmentList } from "@/features/attachments/ui/AttachmentList";
import type { ApiRecord } from "@/shared/client/api";
import { plainText } from "@/shared/client/format";
import type { Attachment } from "@/shared/domain/attachments";
import { useAction } from "@/shared/hooks/useAction";
import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";
import { PlannerLink } from "@/shared/ui/PlannerLink";
import { ViewOnlyFields } from "@/shared/ui/ViewOnly";

import { useEditorDialog } from "../hooks/useEditorDialog";
import { useRecordForm } from "../hooks/useRecordForm";
import { useRecordSaving, type OnSaved } from "../hooks/useRecordSaving";
import { shownField } from "../model/editor/form-rules";
import { fieldsOf } from "../model/editor/form-state";
import type { GuestFacts } from "../model/editor/pairing";
import { sectionsOf } from "../model/editor/sections";
import type { ResourceConfig } from "../model/resource-config";
import { paidTableOf } from "../model/resources";
import { EditorActions } from "./editor/EditorActions";
import { EditorField } from "./editor/EditorField";
import { EditorSections } from "./editor/EditorSections";
import { PartnerSection } from "./editor/PartnerSection";
import { SameNameDialog } from "./editor/SameNameDialog";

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
  onSaved: OnSaved;
  /** Something was saved, and the form stays open. */
  onChanged?: () => void;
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

/** To everything that was changed about this guest, and by whom. */
function GuestHistory({
  config,
  record,
  onLeave,
}: Pick<RecordEditorProps, "config" | "record"> & { onLeave: (event: SyntheticEvent) => void }) {
  if (config.key !== "guests" || !record) return null;
  return (
    <PlannerLink className="guest-history" href={`/history?guest=${record.id}`} onClick={onLeave}>
      <NavIcon name="history" />
      {t("This guest's history")}
    </PlannerLink>
  );
}

/** The dialog that adds, changes or shows one record of a list. */
export function RecordEditor(props: RecordEditorProps) {
  const { config, record, records, confirmedGuests = 0, readOnly = false, onClose, onSaved } = props;
  const action = useAction();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialog = useEditorDialog(dialogRef, action.setError);
  const editor = useRecordForm({ config, record, records });
  const { form, rules, subject, facts } = editor;
  const files = useFileEditing({
    table: paidTableOf(config.key),
    itemId: record?.id ?? null,
    files: props.files ?? [],
    onChanged: () => props.onFilesChanged?.(),
    onWaiting: dialog.markDirty,
  });

  const { asked, added, stopAsking, saveAsked, submit } = useRecordSaving(action, {
    editor,
    dialog,
    files,
    onSaved,
    onChanged: () => props.onChanged?.(),
  });

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!readOnly) void submit(event.currentTarget, false);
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
      <form onSubmit={onSubmit} {...dialog.formProps}>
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
            <EditorSections
              sections={sectionsOf(config, fields, form)}
              draw={(field) => (
                <EditorField
                  // Made anew when it stops being required, so it doesn't stay marked in red.
                  key={`${field.name}${field.required ? " *" : ""}`}
                  {...editor}
                  field={field}
                  files={files}
                  confirmedGuests={confirmedGuests}
                />
              )}
              last={<AttachmentList editing={files} label={t("Files")} />}
            />
            <PartnerSection {...editor} onUnlinked={() => props.onChanged?.()} />
          </div>
        </ViewOnlyFields>
        <GuestHistory {...props} onLeave={dialog.leaveBy} />

        <EditorActions
          readOnly={readOnly}
          asking={dialog.askedToDiscard}
          error={action.error}
          added={added}
          saving={action.busy}
          notYet={files.preparing}
          saveLabel={record ? t("Save changes") : t("Save details")}
          onSaveNext={config.key === "guests" && !record ? (form) => void submit(form, true) : undefined}
          onClose={dialog.close}
          onKeepEditing={dialog.keepEditing}
        />
      </form>
      {asked && <SameNameDialog names={asked.names} onConfirm={saveAsked} onClose={stopAsking} />}
    </dialog>
  );
}
