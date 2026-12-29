"use client";

import { useCallback, useEffect, useState } from "react";

import { api } from "@/lib/client/api";
import type { Attachment } from "@/lib/domain/attachments";
import { t, tServer } from "@/lib/i18n";

import { usePlanner } from "./PlannerContext";
import { useToast } from "./Toast";

/** The receipts of every expense, for accounts that may see them; empty for the rest. */
export function useAttachments(wanted = true) {
  const { receipts } = usePlanner();
  const showToast = useToast();
  const [files, setFiles] = useState<Attachment[]>([]);
  const [loads, setLoads] = useState(0);
  const reload = useCallback(() => setLoads((count) => count + 1), []);
  const enabled = wanted && receipts !== "none";

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    api<Attachment[]>("/api/v1/attachments")
      .then((loaded) => !cancelled && setFiles(loaded))
      .catch(
        (error) => !cancelled && showToast(tServer((error as Error).message) || t("Could not load the files."), true),
      );
    return () => {
      cancelled = true;
    };
  }, [enabled, loads, showToast]);

  return { files, reload };
}
