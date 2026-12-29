"use client";

import { useEffect, useRef, useState } from "react";

import { api } from "@/lib/client/api";
import {
  FILE_ACCEPT,
  fileSize,
  fileUrl,
  newPaymentIds,
  prepareFile,
  uploadFile,
  type FileOwner,
} from "@/lib/client/attachments";
import { undoChange } from "@/lib/client/undo";
import type { Attachment } from "@/lib/domain/attachments";
import type { PaidTable } from "@/lib/domain/enums";
import { locale, t, tn, tServer } from "@/lib/i18n";

import { NavIcon } from "./Icons";
import { usePlanner } from "./PlannerContext";
import { ConfirmDialog, SmallDialog } from "./SmallDialog";

/** A paperclip and how many files an expense has; nothing when it has none. */
export function FilesBadge({ files, table, id }: { files: Attachment[]; table: PaidTable; id: number }) {
  const count = files.filter((file) => file.item_table === table && file.item_id === id).length;
  if (!count) return null;
  const label = tn(count, "{n} file", "{n} files");
  return (
    <span className="tag files-badge" title={label}>
      <NavIcon name="paperclip" />
      <span aria-hidden="true">{count}</span>
      <span className="visually-hidden">{label}</span>
    </span>
  );
}

/** The item itself, or the key of one of the payments in the form. */
type Slot = "item" | (string & {});

/** A file picked in the form that isn't attached yet. */
interface Upload {
  key: string;
  slot: Slot;
  name: string;
  /** Ready to send; null while a photo is being converted. */
  file: File | null;
  status: "preparing" | "waiting" | "sending" | "failed";
  percent: number;
  error?: string;
}

interface PaymentSlot {
  key: string;
  id?: number;
}

/**
 * The files of the expense being edited. They are uploaded and removed right
 * away, without waiting for Save; those of a new expense or payment wait for
 * it to be saved first (sendWaiting).
 */
export function useFileEditing({
  table,
  itemId,
  files,
  onChanged,
  onWaiting,
}: {
  table: PaidTable | null;
  itemId: number | null;
  files: Attachment[];
  onChanged: () => void;
  /** A file now depends on saving the form. */
  onWaiting: () => void;
}) {
  const { receipts } = usePlanner();
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [removed, setRemoved] = useState<Array<{ file: Attachment; changeId: number | null; permanently?: boolean }>>(
    [],
  );
  // Uploads go on when the dialog closes; their result then only refreshes the list.
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  const patch = (key: string, change: Partial<Upload>) =>
    setUploads((current) => current.map((upload) => (upload.key === key ? { ...upload, ...change } : upload)));
  const drop = (key: string) => setUploads((current) => current.filter((upload) => upload.key !== key));
  const reason = (error: unknown) => tServer((error as Error).message) || t("The file could not be added.");

  async function send(key: string, owner: FileOwner, file: File) {
    patch(key, { status: "sending", percent: 0 });
    await uploadFile(owner, file, (percent) => patch(key, { percent }));
    onChanged();
    drop(key);
  }

  async function add(slot: Slot, paymentId: number | null, picked: File[]) {
    if (!table) return;
    const batch = picked.map((file) => ({ key: crypto.randomUUID(), file }));
    setUploads((current) => [
      ...current,
      ...batch.map(({ key, file }) => ({
        key,
        slot,
        name: file.name,
        file: null,
        status: "preparing" as const,
        percent: 0,
      })),
    ]);
    // One at a time: several big photos at once can run a phone out of memory.
    for (const { key, file } of batch) {
      try {
        const ready = await prepareFile(file);
        patch(key, { file: ready, name: ready.name });
        if (itemId !== null && (slot === "item" || paymentId !== null)) {
          await send(key, { item_table: table, item_id: itemId, payment_id: paymentId }, ready);
        } else {
          patch(key, { status: "waiting" });
          onWaiting();
        }
      } catch (error) {
        patch(key, { status: "failed", error: reason(error) });
      }
    }
  }

  /** Sends the files that waited for Save. Returns the names of those that could not be added. */
  async function sendWaiting(
    saved: { id: number; payments?: Array<{ id: number }> },
    payments: PaymentSlot[],
  ): Promise<string[]> {
    if (!table) return [];
    const added = payments.filter((payment) => payment.id === undefined);
    const ids = newPaymentIds(
      saved.payments ?? [],
      payments.map((payment) => payment.id),
    );
    const failed: string[] = [];
    for (const { key, slot, file, status, name } of uploads) {
      if (status !== "waiting" || !file) continue;
      const index = added.findIndex((payment) => payment.key === slot);
      if (slot !== "item" && index < 0) continue; // Its payment was taken out of the form.
      try {
        await send(
          key,
          { item_table: table, item_id: saved.id, payment_id: slot === "item" ? null : ids[index] },
          file,
        );
      } catch {
        failed.push(name);
      }
    }
    return failed;
  }

  async function remove(file: Attachment): Promise<void> {
    const { change_id } = await api<{ change_id: number | null }>(`/api/v1/attachments/${file.id}`, {
      method: "DELETE",
    });
    if (open.current) setRemoved((current) => [...current, { file, changeId: change_id }]);
    onChanged();
  }

  /** Deletes the file from the storage as well, whether it was removed before or not. */
  async function deletePermanently(file: Attachment): Promise<void> {
    await api(`/api/v1/attachments/${file.id}?permanently=true`, { method: "DELETE" });
    if (open.current)
      setRemoved((current) => [
        ...current.filter((other) => other.file.id !== file.id),
        { file, changeId: null, permanently: true },
      ]);
    onChanged();
  }

  async function restore(id: number, changeId: number): Promise<void> {
    await undoChange(changeId);
    setRemoved((current) => current.filter(({ file }) => file.id !== id));
    onChanged();
  }

  return {
    /** False hides everything about files: this account may not see them, or the record has no price. */
    shown: table !== null && receipts !== "none",
    canManage: receipts === "manage",
    /** A photo is still being converted: saving now would leave it out. */
    preparing: uploads.some((upload) => upload.status === "preparing" && upload.file === null),
    filesOf: (paymentId: number | null) =>
      files.filter((file) => file.item_table === table && file.item_id === itemId && file.payment_id === paymentId),
    removedOf: (paymentId: number | null) => removed.filter(({ file }) => file.payment_id === paymentId),
    uploadsOf: (slot: Slot) => uploads.filter((upload) => upload.slot === slot),
    add,
    drop,
    remove,
    deletePermanently,
    restore,
    sendWaiting,
  };
}

export type FileEditing = ReturnType<typeof useFileEditing>;

const irreversible = () => t("It is deleted from the storage too. This is irreversible: nobody can bring it back.");

/** Asks how to delete a file: so that it can come back, or for good. */
function DeleteFileDialog({ file, editing, onClose }: { file: Attachment; editing: FileEditing; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(work: (file: Attachment) => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await work(file);
      onClose();
    } catch (failure) {
      setError(tServer((failure as Error).message) || t("The file could not be changed."));
      setBusy(false);
    }
  }

  return (
    <SmallDialog title={t("Delete {name}?", { name: file.file_name })} onClose={onClose}>
      {(close) => (
        <div className="member-form delete-file">
          <div>
            <button
              className="button button-secondary"
              type="button"
              disabled={busy}
              aria-describedby="delete-file-hint"
              onClick={() => run(editing.remove)}
            >
              {t("Delete")}
            </button>
            <small className="field-hint" id="delete-file-hint">
              {t("You can bring it back from the history for 30 days, or less if the storage fills up.")}
            </small>
          </div>
          <div>
            <button
              className="button button-secondary discard-button"
              type="button"
              disabled={busy}
              aria-describedby="delete-permanently-hint"
              onClick={() => run(editing.deletePermanently)}
            >
              {t("Delete permanently")}
            </button>
            <small className="field-hint" id="delete-permanently-hint">
              {irreversible()}
            </small>
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button className="button button-quiet" type="button" onClick={close}>
            {t("Cancel")}
          </button>
        </div>
      )}
    </SmallDialog>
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
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<{ file: Attachment; removed: boolean } | null>(null);
  if (!editing.shown) return null;

  const slot = payment?.key ?? "item";
  // A payment that isn't saved yet has no files of its own.
  const paymentId = payment ? (payment.id ?? null) : null;
  const unsaved = payment !== undefined && payment.id === undefined;
  const removed = unsaved ? [] : editing.removedOf(paymentId);
  const removedIds = new Set(removed.map(({ file }) => file.id));
  const files = unsaved ? [] : editing.filesOf(paymentId).filter((file) => !removedIds.has(file.id));
  const uploads = editing.uploadsOf(slot);
  if (payment && !editing.canManage && !files.length) return null;

  async function run(id: number, work: () => Promise<void>) {
    setBusy(id);
    setError(null);
    try {
      await work();
    } catch (failure) {
      setError(tServer((failure as Error).message) || t("The file could not be changed."));
    } finally {
      setBusy(null);
    }
  }

  // The real file field lies, see-through, over what looks like a button: the
  // tap lands on the field itself. Opening a hidden one from a script is slow
  // or ignored in some iPhone browsers.
  const fileButton = (text: string, icon: "paperclip" | "photo", fromCamera: boolean) => (
    <span
      className={`${payment ? "link-button" : "button button-secondary"} file-button${fromCamera ? " take-photo" : ""}`}
    >
      <NavIcon name={icon} />
      <span aria-hidden="true">{text}</span>
      <input
        type="file"
        accept={fromCamera ? "image/*" : FILE_ACCEPT}
        multiple={!fromCamera}
        capture={fromCamera ? "environment" : undefined}
        data-camera={fromCamera || undefined}
        aria-label={`${text}: ${label}`}
        // Picking a file isn't typing: it must not count as an unsaved change.
        onInput={(event) => event.stopPropagation()}
        onChange={(event) => {
          event.stopPropagation();
          const picked = [...(event.target.files ?? [])];
          event.target.value = "";
          if (picked.length) void editing.add(slot, paymentId, picked);
        }}
      />
    </span>
  );

  return (
    <div
      className={payment ? "attachments payment-files" : "form-field is-wide attachments"}
      role="group"
      aria-label={label}
    >
      {!payment && <span>{label}</span>}
      {files.length + removed.length + uploads.length > 0 && (
        <ul className="attachment-list">
          {files.map((file) => (
            <li key={file.id} className="attachment">
              <NavIcon name={file.content_type.startsWith("image/") ? "photo" : "documents"} />
              <a href={fileUrl(file)} target="_blank" rel="noopener">
                {file.file_name}
              </a>
              <small>
                {fileSize(file.size, locale())} · {new Date(file.created_at).toLocaleDateString(locale())}
              </small>
              {editing.canManage && (
                <button
                  className="icon-button"
                  type="button"
                  disabled={busy === file.id}
                  aria-label={t("Remove file {name}", { name: file.file_name })}
                  onClick={() => setDeleting({ file, removed: false })}
                >
                  ×
                </button>
              )}
            </li>
          ))}
          {removed.map(({ file, changeId, permanently }) => (
            <li key={file.id} className="attachment is-removed">
              <NavIcon name="trash" />
              <span className="attachment-name">{file.file_name}</span>
              <small role="status">{permanently ? t("Deleted permanently") : t("Removed")}</small>
              {changeId !== null && (
                <button
                  className="link-button"
                  type="button"
                  disabled={busy === file.id}
                  onClick={() => run(file.id, () => editing.restore(file.id, changeId))}
                >
                  {t("Undo")}
                </button>
              )}
              {!permanently && (
                <button
                  className="link-button is-danger"
                  type="button"
                  disabled={busy === file.id}
                  onClick={() => setDeleting({ file, removed: true })}
                >
                  {t("Delete permanently")}
                </button>
              )}
            </li>
          ))}
          {uploads.map((upload) => (
            <li key={upload.key} className={`attachment${upload.status === "failed" ? " is-failed" : ""}`}>
              <NavIcon name="paperclip" />
              <span className="attachment-name">{upload.name}</span>
              <small role={upload.status === "failed" ? "alert" : "status"}>
                {upload.status === "failed"
                  ? upload.error
                  : upload.status === "waiting"
                    ? t("Added when you save")
                    : upload.status === "sending"
                      ? t("Uploading… {n}%", { n: upload.percent })
                      : t("Preparing…")}
              </small>
              {upload.status === "sending" && <progress max={100} value={upload.percent} aria-hidden="true" />}
              {(upload.status === "failed" || upload.status === "waiting") && (
                <button
                  className="icon-button"
                  type="button"
                  aria-label={t("Remove file {name}", { name: upload.name })}
                  onClick={() => editing.drop(upload.key)}
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && (
        <small className="attachment-error" role="alert">
          {error}
        </small>
      )}
      {deleting && !deleting.removed && (
        <DeleteFileDialog file={deleting.file} editing={editing} onClose={() => setDeleting(null)} />
      )}
      {deleting?.removed && (
        <ConfirmDialog
          title={t("Delete {name} permanently?", { name: deleting.file.file_name })}
          text={irreversible()}
          action={t("Delete permanently")}
          danger
          onConfirm={async () => {
            await editing.deletePermanently(deleting.file);
            setDeleting(null);
          }}
          onClose={() => setDeleting(null)}
        />
      )}
      {editing.canManage ? (
        <div className="attachment-actions">
          {fileButton(payment ? t("Add receipt") : t("Add files"), "paperclip", false)}
          {fileButton(t("Take photo"), "photo", true)}
        </div>
      ) : (
        !files.length && <small>{t("No files yet")}</small>
      )}
      {!payment && editing.canManage && (
        <small className="field-hint">
          {t("Contracts, offers and invoices: photos, PDF or Word, up to 8 MB each.")}
        </small>
      )}
    </div>
  );
}
