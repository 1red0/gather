"use client";

import { useState } from "react";

import type { Attachment } from "@/shared/domain/attachments";
import { useAction } from "@/shared/hooks/useAction";
import { t } from "@/shared/i18n";
import { ConfirmDialog } from "@/shared/ui/SmallDialog";

import type { FileEditing } from "../hooks/useFileEditing";
import type { PaymentSlot } from "../model/uploads";
import { AddFiles } from "./AddFiles";
import { DeleteFileDialog, irreversible } from "./DeleteFileDialog";
import { FileRow, RemovedRow, UploadRow } from "./FileRows";

/** The files of an expense, or of one payment, with those just removed and those on their way. */
function filesIn(editing: FileEditing, payment: PaymentSlot | undefined) {
  const slot = payment?.key ?? "item";
  const uploads = editing.uploadsOf(slot);
  const paymentId = payment ? (payment.id ?? null) : null;
  // A payment that isn't saved yet has no files of its own.
  if (payment && payment.id === undefined) return { slot, paymentId, uploads, removed: [], files: [] };
  const removed = editing.removedOf(paymentId);
  const files = editing.filesOf(paymentId).filter((file) => !removed.some((gone) => gone.file.id === file.id));
  return { slot, paymentId, uploads, removed, files };
}

/** Asks before a file goes: so that it can come back, or for good when it was removed already. */
function DeleteQuestion({
  file,
  removed,
  editing,
  onClose,
}: {
  file: Attachment;
  removed: boolean;
  editing: FileEditing;
  onClose: () => void;
}) {
  if (!removed) return <DeleteFileDialog file={file} editing={editing} onClose={onClose} />;
  return (
    <ConfirmDialog
      title={t("Delete {name} permanently?", { name: file.file_name })}
      text={irreversible()}
      action={t("Delete permanently")}
      danger
      onConfirm={async () => {
        await editing.deletePermanently(file);
        onClose();
      }}
      onClose={onClose}
    />
  );
}

type Rows = ReturnType<typeof filesIn>;

function Files({
  editing,
  rows: { files, removed, uploads },
  onDelete,
}: {
  editing: FileEditing;
  rows: Rows;
  onDelete: (file: Attachment, removed: boolean) => void;
}) {
  const { error, run } = useAction();
  const [busy, setBusy] = useState<number | null>(null);

  async function restore(id: number, changeId: number) {
    setBusy(id);
    await run(() => editing.restore(id, changeId), t("The file could not be changed."));
    setBusy(null);
  }

  return (
    <>
      {files.length + removed.length + uploads.length > 0 && (
        <ul className="attachment-list">
          {files.map((file) => (
            <FileRow
              key={file.id}
              file={file}
              busy={busy === file.id}
              onRemove={editing.canManage ? () => onDelete(file, false) : undefined}
            />
          ))}
          {removed.map(({ file, changeId, permanently = false }) => (
            <RemovedRow
              key={file.id}
              file={file}
              busy={busy === file.id}
              permanently={permanently}
              onUndo={changeId === null ? undefined : () => restore(file.id, changeId)}
              onDelete={() => onDelete(file, true)}
            />
          ))}
          {uploads.map((upload) => (
            <UploadRow key={upload.key} upload={upload} onDrop={() => editing.drop(upload.key)} />
          ))}
        </ul>
      )}
      {error && (
        <small className="attachment-error" role="alert">
          {error}
        </small>
      )}
    </>
  );
}

/** The files of an expense, or of one payment (`payment`): open, add, remove. */
export function AttachmentList({
  editing,
  payment,
  label,
}: {
  editing: FileEditing;
  payment?: PaymentSlot;
  label: string;
}) {
  const [deleting, setDeleting] = useState<{ file: Attachment; removed: boolean } | null>(null);
  const rows = filesIn(editing, payment);
  const { canManage } = editing;
  const isEmpty = rows.files.length === 0;
  if (!editing.shown || (payment && !canManage && isEmpty)) return null;
  return (
    <div
      className={payment ? "attachments payment-files" : "form-field is-wide attachments"}
      role="group"
      aria-label={label}
    >
      {!payment && <span>{label}</span>}
      <Files editing={editing} rows={rows} onDelete={(file, removed) => setDeleting({ file, removed })} />
      {deleting && <DeleteQuestion {...deleting} editing={editing} onClose={() => setDeleting(null)} />}
      {canManage ? (
        <AddFiles
          label={label}
          ofPayment={!!payment}
          onPick={(picked) => void editing.add(rows.slot, rows.paymentId, picked)}
        />
      ) : (
        isEmpty && <small>{t("No files yet")}</small>
      )}
    </div>
  );
}
