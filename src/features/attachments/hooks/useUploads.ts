"use client";

import { useState } from "react";

import { errorText } from "@/shared/client/error-text";
import type { PaidTable } from "@/shared/domain/enums";
import { t } from "@/shared/i18n";
import { itemAt } from "@/shared/item-at";

import { newPaymentIds, prepareFile, uploadFile, type FileOwner } from "../model/attachments";
import type { PaymentSlot, Slot, Upload } from "../model/uploads";

interface UploadsOf {
  table: PaidTable | null;
  itemId: number | null;
  onChanged: () => void;
  /** A file now depends on saving the form. */
  onWaiting: () => void;
}

/** Where a file that waited for Save goes; null when its payment was taken out of the form. */
function ownersAfterSaving(saved: { id: number; payments?: Array<{ id: number }> }, payments: PaymentSlot[]) {
  const added = payments.filter((payment) => payment.id === undefined);
  const ids = newPaymentIds(
    saved.payments ?? [],
    payments.map((payment) => payment.id),
  );
  return (slot: Slot): Omit<FileOwner, "item_table"> | null => {
    if (slot === "item") return { item_id: saved.id, payment_id: null };
    const index = added.findIndex((payment) => payment.key === slot);
    return index < 0 ? null : { item_id: saved.id, payment_id: itemAt(ids, index) };
  };
}

/** The files picked in the form that aren't attached yet. */
export function useUploads({ table, itemId, onChanged, onWaiting }: UploadsOf) {
  const [uploads, setUploads] = useState<Upload[]>([]);
  const patch = (key: string, change: Partial<Upload>) =>
    setUploads((current) => current.map((upload) => (upload.key === key ? { ...upload, ...change } : upload)));
  const drop = (key: string) => setUploads((current) => current.filter((upload) => upload.key !== key));

  async function send(key: string, owner: FileOwner, file: File) {
    patch(key, { status: "sending", percent: 0 });
    await uploadFile(owner, file, (percent) => patch(key, { percent }));
    onChanged();
    drop(key);
  }

  /** Makes a file ready, then sends it, or keeps it until its expense or payment is saved. */
  async function start(key: string, picked: File, owner: FileOwner | null) {
    try {
      const file = await prepareFile(picked);
      patch(key, { file, name: file.name });
      if (owner) return await send(key, owner, file);
      patch(key, { status: "waiting" });
      onWaiting();
    } catch (error) {
      patch(key, { status: "failed", error: errorText(error, t("The file could not be added.")) });
    }
  }

  async function add(slot: Slot, paymentId: number | null, picked: File[]) {
    if (!table) return;
    const isSaved = itemId !== null && (slot === "item" || paymentId !== null);
    const owner = isSaved ? { item_table: table, item_id: itemId, payment_id: paymentId } : null;
    const batch = picked.map((file) => ({ key: crypto.randomUUID(), file }));
    const waiting = { slot, file: null, status: "preparing" as const, percent: 0 };
    setUploads((current) => [...current, ...batch.map(({ key, file }) => ({ ...waiting, key, name: file.name }))]);
    // One at a time: several big photos at once can run a phone out of memory.
    for (const { key, file } of batch) await start(key, file, owner);
  }

  /** Sends the files that waited for Save. Returns the names of those that could not be added. */
  async function sendWaiting(
    saved: { id: number; payments?: Array<{ id: number }> },
    payments: PaymentSlot[],
  ): Promise<string[]> {
    if (!table) return [];
    const ownerOf = ownersAfterSaving(saved, payments);
    const failed: string[] = [];
    for (const { key, slot, file, status, name } of uploads) {
      const owner = ownerOf(slot);
      if (status !== "waiting" || !file || !owner) continue;
      await send(key, { item_table: table, ...owner }, file).catch(() => failed.push(name));
    }
    return failed;
  }

  return {
    /** A photo is still being converted: saving now would leave it out. */
    preparing: uploads.some((upload) => upload.status === "preparing" && upload.file === null),
    uploadsOf: (slot: Slot) => uploads.filter((upload) => upload.slot === slot),
    add,
    drop,
    sendWaiting,
  };
}
