"use client";

import { useRouter } from "next/navigation";
import { useRef } from "react";

import { api } from "@/shared/client/api";
import { t } from "@/shared/i18n";
import { useToast } from "@/shared/ui/Toast";

const isMissing = () =>
  api<{ design: string | null }>("/api/v1/invitation").then(
    ({ design }) => design === null,
    // It is only a hint: the link was made all the same.
    () => false,
  );

/**
 * Says something about a guest's link, and with the first one that no
 * invitation was picked yet. Links already sent open with it once it is.
 */
export function useNoInvitationHint() {
  const showToast = useToast();
  const router = useRouter();
  const asked = useRef(false);

  return async (message = "") => {
    const isFirst = !asked.current;
    asked.current = true;
    if (!isFirst || !(await isMissing())) return message && showToast(message);
    const hint = t("You haven't picked an invitation yet, so links open straight at the answer form.");
    showToast(`${message} ${hint}`.trim(), false, {
      label: t("Pick an invitation"),
      onClick: () => router.push("/settings"),
    });
  };
}
