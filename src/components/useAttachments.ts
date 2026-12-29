"use client";

import type { Attachment } from "@/lib/domain/attachments";
import { t } from "@/lib/i18n";

import { usePlanner } from "./PlannerContext";
import { useErrorToast, useLoaded } from "./useLoaded";

const NONE: Attachment[] = [];

/** The receipts of every expense, for accounts that may see them; empty for the rest. */
export function useAttachments(wanted = true) {
  const { receipts } = usePlanner();
  const { data, error, reload } = useLoaded<Attachment[]>(
    wanted && receipts !== "none" ? "/api/v1/attachments" : null,
    t("Could not load the files."),
  );
  useErrorToast(error);
  return { files: data ?? NONE, reload };
}
