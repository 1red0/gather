"use client";

import { useRef, useState } from "react";

import { api } from "@/shared/client/api";
import { useAction } from "@/shared/hooks/useAction";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { currentLang, t } from "@/shared/i18n";
import { CopyButton } from "@/shared/ui/CopyButton";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { SmallDialog } from "@/shared/ui/SmallDialog";

/** The new link, the one time it can be read. */
function NewLink({ url, onUsed }: { url: string; onUsed: () => void }) {
  const field = useRef<HTMLInputElement>(null);
  return (
    <div className="member-form">
      <p className="page-description">
        {t("Keep the link to yourself: whoever has it sees these days too. It can't be shown again.")}
      </p>
      <input
        ref={field}
        className="link-dialog-url"
        type="text"
        readOnly
        value={url}
        aria-label={t("Calendar link")}
        onFocus={(event) => event.currentTarget.select()}
      />
      <p className="page-description">
        {t(
          "On an iPhone or a Mac, open it in the calendar. For Google Calendar, copy it and, on a computer, add it under Other calendars, From URL.",
        )}
      </p>
      <div className="link-dialog-actions">
        <CopyButton text={url} label={t("Copy link")} source={field} onCopied={onUsed} quiet />
        <a className="button button-primary" href={url.replace(/^https?:/, "webcal:")} onClick={onUsed}>
          {t("Open in the calendar")}
        </a>
      </div>
    </div>
  );
}

/** Lets a member follow the wedding's calendar in the app where they keep their own. */
export function FollowDialog({ weddingId, onClose }: { weddingId: number; onClose: () => void }) {
  const address = `/api/v1/weddings/${weddingId}/calendar`;
  const { data, setData, error: failed } = useLoaded<{ made: boolean }>(address);
  const { busy, error, run } = useAction();
  const [url, setUrl] = useState<string | null>(null);
  const [used, setUsed] = useState(false);

  const make = () =>
    run(async () => {
      const { token } = await api<{ token: string }>(address, { method: "POST" });
      setUrl(`${window.location.origin}/api/calendar/${token}?lang=${currentLang()}`);
    });
  const stop = () =>
    run(async () => {
      await api(address, { method: "DELETE" });
      setData({ made: false });
    });

  return (
    // Not closed by a tap outside until the link was used: it is gone after that.
    <SmallDialog title={t("In your calendar")} isDirty={() => busy || (url !== null && !used)} onClose={onClose}>
      {() =>
        url === null ? (
          <div className="member-form">
            <p className="page-description">
              {t(
                "See the ceremonies, the tasks and the payments left in the calendar you already use, on your phone or computer. It follows what changes here, usually within a day.",
              )}
            </p>
            {data?.made && (
              <p className="page-description">
                {t("You have a link already. A new one stops it, in every calendar that follows it.")}
              </p>
            )}
            <ErrorMessage error={error ?? failed} />
            <div className="link-dialog-actions">
              {data?.made && (
                <button
                  className="button button-secondary discard-button"
                  type="button"
                  disabled={busy}
                  onClick={() => void stop()}
                >
                  {t("Stop the link")}
                </button>
              )}
              <button
                className="button button-primary"
                type="button"
                disabled={busy || !data}
                aria-busy={busy}
                onClick={() => void make()}
              >
                {data?.made ? t("Make a new link") : t("Make the link")}
              </button>
            </div>
          </div>
        ) : (
          <NewLink url={url} onUsed={() => setUsed(true)} />
        )
      }
    </SmallDialog>
  );
}
