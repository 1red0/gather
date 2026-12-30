"use client";

import { useState } from "react";

import { api } from "@/shared/client/api";
import { CLIPBOARD_WAIT_MS, copyNow, settleWithin, startClipboardWrite } from "@/shared/client/clipboard";
import type { Guest } from "@/shared/domain/records";
import { useToastAction } from "@/shared/hooks/useAction";
import { t } from "@/shared/i18n";

import { findPartner } from "../model/pairs";
import { useNoInvitationHint } from "./useNoInvitationHint";

const rsvpUrl = (token: string) => `${window.location.origin}/rsvp/${token}`;

const newLink = async (guest: Guest): Promise<string> => {
  const { token } = await api<{ token: string }>(`/api/v1/guests/${guest.id}/rsvp-link`, { method: "POST" });
  return rsvpUrl(token);
};

/** Copies guests' RSVP links, making the ones that aren't there yet. */
export function useRsvpLinks(guests: Guest[], onMade: () => void) {
  const say = useNoInvitationHint();
  const { run } = useToastAction();
  /** The guest whose link is being fetched. */
  const [copying, setCopying] = useState<number | null>(null);
  /** A link the browser wouldn't copy, to show instead. */
  const [shown, setShown] = useState<{ name: string; url: string } | null>(null);

  /** Whether the new link was copied. */
  async function copyNew(guest: Guest): Promise<boolean> {
    // Handing the clipboard a promise of the link starts the copy now, inside
    // the tap, and fills it in once the link arrives. Some browsers refuse
    // that or leave it pending for good, so it is never awaited without a limit.
    const link = newLink(guest);
    const written = startClipboardWrite(link);
    const url = await link;
    // The guest now has a link: show it in the list straight away.
    onMade();
    if (copyNow(url) || (await settleWithin(written, CLIPBOARD_WAIT_MS))) return true;
    // Show the link with its own Copy and Share buttons, which work from a fresh tap.
    setShown({ name: guest.name, url });
    return false;
  }

  async function copy(guest: Guest) {
    if (copying !== null) return;
    const sayCopied = () =>
      void say(t("RSVP link for {name} copied. Send it by message or email.", { name: guest.name }));

    // A link made before came with the list: copy it during the tap itself,
    // the only moment an iPhone surely allows it.
    const known = guest.rsvp_token ?? findPartner(guest, guests)?.rsvp_token;
    if (known && copyNow(rsvpUrl(known))) return sayCopied();

    setCopying(guest.id);
    await run(async () => {
      if (await copyNew(guest)) sayCopied();
    }, t("Could not create the RSVP link."));
    setCopying(null);
  }

  function hideShown() {
    setShown(null);
    void say();
  }

  return { copying, copy, shown, hideShown };
}
