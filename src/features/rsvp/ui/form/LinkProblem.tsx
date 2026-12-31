"use client";

import type { ReactNode } from "react";

import { QuickSwitches } from "@/shared/appearance/QuickSwitches";
import { t } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";

const Problem = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="rsvp-card">
    <QuickSwitches className="card-switches" />
    <h1 tabIndex={-1}>{title}</h1>
    {children}
  </div>
);

/** Nothing is behind the link: it was cut in the chat, or the guest is no longer on the list. */
export const NoSuchLink = () => (
  <Problem title={t("This link doesn't open")}>
    <p className="page-description">
      {t("Part of it may be missing. Open it again from the message you got, or ask the couple to send it once more.")}
    </p>
  </Problem>
);

/** The couple cancelled it. */
export const NoWedding = () => (
  <Problem title={t("The wedding is no longer taking place")}>
    <p className="page-description">{t("You don't need to answer any more.")}</p>
  </Problem>
);

/** The link may well be right, but nothing came. */
export const CouldNotOpen = ({ error, onRetry }: { error: string; onRetry: () => void }) => (
  <Problem title={t("The invitation couldn't be opened")}>
    <ErrorMessage error={error} />
    <button className="button button-primary" type="button" onClick={onRetry}>
      {t("Try once more")}
    </button>
  </Problem>
);
