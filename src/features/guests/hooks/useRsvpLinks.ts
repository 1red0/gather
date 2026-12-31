"use client";

import { useRef, useState } from "react";

import { api } from "@/shared/client/api";
import type { WeddingDates } from "@/shared/client/event-details";
import type { Guest } from "@/shared/domain/records";
import { useToastAction } from "@/shared/hooks/useAction";
import { t, type Lang } from "@/shared/i18n";

import type { Addressee } from "../model/invitation-message";
import { findPartner } from "../model/pairs";

/** What a guest would miss on their link. */
export type Missing = "event" | "design" | null;

interface AboutLinks {
  /** The couple's names, to sign with. */
  couple: string | null;
  missing: Missing;
}

interface CoupleCard {
  design: string | null;
  names: string | null;
  suggested_names: string | null;
}

function whatIsMissing(event: WeddingDates, { design }: CoupleCard): Missing {
  if (!event.event_date || !event.location_name) return "event";
  return design === null ? "design" : null;
}

/** What the message needs of the wedding. It is only a help: without it the link can be sent all the same. */
async function aboutLinks(): Promise<AboutLinks> {
  try {
    const [event, card] = await Promise.all([
      api<WeddingDates>("/api/v1/event"),
      api<CoupleCard>("/api/v1/invitation"),
    ]);
    return { couple: card.names ?? card.suggested_names, missing: whatIsMissing(event, card) };
  } catch {
    return { couple: null, missing: null };
  }
}

async function tokenOf(guest: Guest, partner: Guest | undefined): Promise<{ token: string; isNew: boolean }> {
  const known = guest.rsvp_token ?? partner?.rsvp_token;
  if (known) return { token: known, isNew: false };
  const { token } = await api<{ token: string }>(`/api/v1/guests/${guest.id}/rsvp-link`, { method: "POST" });
  return { token, isNew: true };
}

/** The couple's own wording, by language, until the page is left. */
export type Patterns = Partial<Record<Lang, string>>;

/** Opens a guest's link, with the message to send it with, making the ones that aren't there yet. */
export function useRsvpLinks(guests: Guest[], onMade: () => void) {
  const { run } = useToastAction();
  /** The guest whose link is being fetched. */
  const [opening, setOpening] = useState<number | null>(null);
  const [shown, setShown] = useState<(AboutLinks & { to: Addressee }) | null>(null);
  const [patterns, setPatterns] = useState<Patterns>({});
  const opened = useRef<Guest | null>(null);

  async function open(guest: Guest) {
    if (opening !== null) return;
    setOpening(guest.id);
    await run(async () => {
      const partner = findPartner(guest, guests);
      const [{ token, isNew }, about] = await Promise.all([tokenOf(guest, partner), aboutLinks()]);
      if (isNew) onMade();
      opened.current = guest;
      setShown({
        ...about,
        to: {
          names: [guest.name, ...(partner ? [partner.name] : [])],
          phone: guest.phone ?? partner?.phone ?? null,
          url: `${window.location.origin}/rsvp/${token}`,
        },
      });
    }, t("Could not create the RSVP link."));
    setOpening(null);
  }

  /** Its link was sent, or copied to be sent: noted once, for the guest whose link is open. */
  async function markSent() {
    const guest = opened.current;
    if (!guest || guest.rsvp_sent) return;
    await run(async () => {
      await api(`/api/v1/guests/${guest.id}/rsvp-link`, { method: "PUT" });
      opened.current = null;
      onMade();
    }, t("Could not save these details."));
  }

  return {
    opening,
    open,
    shown,
    markSent,
    close: () => setShown(null),
    patterns,
    keepPattern: (lang: Lang, pattern: string) => setPatterns((current) => ({ ...current, [lang]: pattern })),
  };
}

export type RsvpLinks = ReturnType<typeof useRsvpLinks>;
