"use client";

import { HomeBrand, HomeLink } from "@/shared/appearance/HomeLink";
import { formatDate } from "@/shared/client/format";
import { t } from "@/shared/i18n";

import { QuickSwitches } from "@/shared/appearance/QuickSwitches";

import { Keeping } from "./notice/Keeping";
import { Responsibility } from "./notice/Responsibility";
import { Rights } from "./notice/Rights";
import { Safety } from "./notice/Safety";
import { WhoseData } from "./notice/WhoseData";

/**
 * The day the text below last changed. docs/guides/privacy.md says when
 * it has to change, and that Andrei approves every change.
 */
const UPDATED = "2026-12-31";

/** What the app does with personal data: only what it really does. */
export function PrivacyNotice({
  controller,
  email,
  google,
}: {
  /** Who answers for the data, by name. */
  controller: string | null;
  /** Where to write to them. */
  email: string | null;
  /** Whether people can sign in with Google here. */
  google: boolean;
}) {
  return (
    <main className="login-page">
      <article className="login-card privacy-card">
        <QuickSwitches className="card-switches" />
        <HomeBrand />
        <p className="eyebrow">{t("YOUR DATA")}</p>
        <h1>{t("Data and privacy")}</h1>
        <p className="page-description">
          {t(
            "What Gather knows about you, what it is used for and what you can ask for, under the General Data Protection Regulation (GDPR).",
          )}
        </p>

        <Responsibility controller={controller} email={email} />
        <WhoseData google={google} />
        <Safety google={google} />
        <Keeping google={google} />
        <Rights email={email} />
        <p className="login-note">{t("Last changed on {date}.", { date: formatDate(UPDATED) })}</p>
      </article>
      <p className="login-home">
        <HomeLink>{t("To the home page")}</HomeLink>
      </p>
    </main>
  );
}
