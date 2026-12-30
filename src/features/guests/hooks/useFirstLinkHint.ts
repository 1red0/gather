"use client";

import { useRouter } from "next/navigation";
import { useRef } from "react";

import { api } from "@/shared/client/api";
import type { WeddingDates } from "@/shared/client/event-details";
import { t } from "@/shared/i18n";
import { useToast } from "@/shared/ui/Toast";

interface Hint {
  text: string;
  label: string;
  href: string;
}

/** What guests would miss on their links, the worst first; null when it is all there. */
async function whatIsMissing(): Promise<Hint | null> {
  const [event, { design }] = await Promise.all([
    api<WeddingDates>("/api/v1/event"),
    api<{ design: string | null }>("/api/v1/invitation"),
  ]);
  if (!event.event_date || !event.location_name)
    return {
      text: t("The date or the place of the party is still missing; guests won't find it on their link."),
      label: t("Fill it in"),
      href: "/event",
    };
  if (design !== null) return null;
  return {
    text: t("You haven't picked an invitation yet, so links open straight at the answer form."),
    label: t("Pick an invitation"),
    href: "/settings",
  };
}

/**
 * Says something about a guest's link, and with the first one what guests
 * would miss on it. Links already sent show it once it is filled in.
 */
export function useFirstLinkHint() {
  const showToast = useToast();
  const router = useRouter();
  const asked = useRef(false);

  return async (message = "") => {
    const isFirst = !asked.current;
    asked.current = true;
    // It is only a hint: the link was made all the same.
    const hint = isFirst ? await whatIsMissing().catch(() => null) : null;
    if (!hint) return message && showToast(message);
    showToast(`${message} ${hint.text}`.trim(), false, { label: hint.label, onClick: () => router.push(hint.href) });
  };
}
