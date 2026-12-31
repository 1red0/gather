"use client";

import type { Attachment } from "@/shared/domain/attachments";
import { t } from "@/shared/i18n";

import { usePlanner } from "@/shared/ui/PlannerContext";
import { useErrorToast, useLoaded } from "@/shared/hooks/useLoaded";
import { useOnReturn } from "@/shared/hooks/useOnReturn";

const NONE: Attachment[] = [];

/** The receipts of every expense, for accounts that may see them; empty for the rest. */
export function useAttachments(wanted = true) {
  const { receipts } = usePlanner();
  const { data, error, reload } = useLoaded<Attachment[]>(
    wanted && receipts !== "none" ? "/api/v1/attachments" : null,
    t("Could not load the files."),
  );
  useErrorToast(error);
  useOnReturn(reload);
  return { files: data ?? NONE, reload };
}
