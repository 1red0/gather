"use client";

import { currentLang, t } from "@/shared/i18n";

/*
 * Links out of the demo load the whole page (plain <a>): that drops the
 * invented wedding, so the real API answers again.
 */

/** Over every page of the demo: what this is, and where to start for real. */
export function DemoNotice() {
  return (
    <div className="page-content page-top no-print">
      <p className="demo-notice">
        <span>
          {t(
            "This is a demo with an invented wedding. Change anything: nothing is saved, and it starts over when you reload the page.",
          )}
        </span>
        <a href="/sign-up">{t("Make an account")}</a>
      </p>
    </div>
  );
}

/** At the bottom of the demo's menu, where the account is in the app. */
export function DemoExit() {
  return (
    <div className="sidebar-user demo-exit">
      <a className="sign-out" href="/sign-up">
        {t("Make an account")}
      </a>
      <a className="sign-out" href={currentLang() === "en" ? "/en" : "/"}>
        {t("Leave the demo")}
      </a>
    </div>
  );
}
