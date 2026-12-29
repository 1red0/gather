"use client";

import { api } from "@/shared/client/api";
import { MB, type StorageOverview } from "@/shared/domain/storage";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { useUndoToast } from "@/shared/hooks/useUndo";
import { t } from "@/shared/i18n";

const PATH = "/api/v1/storage/overview";

const putTotal = (total_mb: number) => api<StorageOverview>(PATH, { method: "PUT", body: { total_mb } });
const putLimit = (wedding: number, limit_mb: number) =>
  api<StorageOverview>(`/api/v1/weddings/${wedding}/storage`, { method: "PUT", body: { limit_mb } });

/** The app's space for receipts and each wedding's part of it, which only the master account sees and changes. */
export function useStorageLimits(isMaster: boolean) {
  const sayUndo = useUndoToast();
  const { data: storage, setData: setStorage, error, reload } = useLoaded<StorageOverview>(isMaster ? PATH : null);

  /** Saves a number of MB, with Undo. */
  async function save(put: (mb: number) => Promise<StorageOverview>, mb: number, before: number, message: string) {
    setStorage(await put(mb));
    sayUndo(message, async () => setStorage(await put(Math.round(before / MB))));
  }

  return {
    storage,
    error,
    reload,
    ofWedding: (id: number) => storage?.weddings.find((wedding) => wedding.id === id),
    saveTotal: (mb: number) => save(putTotal, mb, storage?.total ?? 0, t("Total storage changed.")),
    saveLimit: (id: number, mb: number) => {
      const before = storage?.weddings.find((wedding) => wedding.id === id)?.limit ?? 0;
      return save((limit) => putLimit(id, limit), mb, before, t("Storage limit changed."));
    },
  };
}

export type StorageLimits = ReturnType<typeof useStorageLimits>;
