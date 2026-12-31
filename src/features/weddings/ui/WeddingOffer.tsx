"use client";

import type { Wedding } from "@/shared/domain/weddings";
import { useToastAction } from "@/shared/hooks/useAction";
import { t } from "@/shared/i18n";

import type { WeddingActions } from "../hooks/useWeddings";

/** On a wedding's card: that it was offered to this person, to take or turn down, or whose answer is awaited. */
export function WeddingOffer({ wedding, actions }: { wedding: Wedding; actions: WeddingActions }) {
  const { busy, run } = useToastAction();
  const { owner, offered_to: name, offered_to_me: isMine } = wedding;
  if (!isMine && !name) return null;
  return (
    <div className="inline-notice is-quiet wedding-offer" role="group" aria-label={t("Who owns the wedding")}>
      <p>
        {isMine
          ? `${owner ? t("{name} wants to give you this wedding.", { name: owner }) : t("You were asked to take over this wedding.")} ${t(
              "As its owner you are one of its admins, and only you can delete it or give it to someone else.",
            )}`
          : t("You offered it to {name}. It stays as it is until they accept.", { name: name ?? "" })}
      </p>
      <div className="wedding-offer-actions">
        <button
          className="button button-quiet"
          type="button"
          disabled={busy}
          onClick={() => void run(() => actions.endOffer(wedding))}
        >
          {isMine ? t("No, thanks") : t("Take the offer back")}
        </button>
        {isMine && (
          <button
            className="button button-secondary"
            type="button"
            disabled={busy}
            onClick={() => void run(() => actions.take(wedding))}
          >
            {t("Take it over")}
          </button>
        )}
      </div>
    </div>
  );
}
