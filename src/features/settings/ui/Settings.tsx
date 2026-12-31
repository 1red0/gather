"use client";

import { WeddingStoragePanel } from "@/features/attachments/ui/WeddingStoragePanel";
import { PrivacyLink } from "@/features/privacy/ui/PrivacyLink";
import { DownloadEverything, whatIsInIt } from "@/features/records/ui/DownloadEverything";
import { ThemeSwitch } from "@/shared/appearance/ThemeSwitch";
import { t } from "@/shared/i18n";
import { PageTitle } from "@/shared/ui/PageTitle";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { PlannerLink } from "@/shared/ui/PlannerLink";
import { SettingsGroup, SettingsRow } from "@/shared/ui/SettingsRow";

import { AccountRows } from "./account/AccountRows";
import { AppContact } from "./AppContact";
import { AppearanceRows } from "./wedding/AppearanceRows";

function WeddingSettings() {
  const { demo, isAdmin, wedding } = usePlanner();
  return (
    <SettingsGroup
      id="wedding-settings"
      icon="rings"
      title={t("The wedding")}
      description={t("The same for everyone in it.")}
    >
      <AppearanceRows />
      <SettingsRow
        id="invitation"
        title={t("Your guests' invitation")}
        hint={t("What a guest sees when they open their link, before they answer.")}
      >
        <PlannerLink className="button button-secondary" href="/invitation">
          {t("Open the invitation")}
        </PlannerLink>
      </SettingsRow>
      {isAdmin && wedding && <WeddingStoragePanel />}
      {!demo && wedding && (
        <SettingsRow id="everything" title={t("A copy of the whole plan")} hint={whatIsInIt()}>
          <DownloadEverything wedding={wedding} />
        </SettingsRow>
      )}
    </SettingsGroup>
  );
}

function OwnSettings() {
  const { demo } = usePlanner();
  return (
    <SettingsGroup
      id="account-settings"
      icon="accounts"
      title={demo ? t("This device") : t("Your account")}
      description={demo ? t("What you pick here is only yours.") : t("Yours, whichever wedding is open.")}
    >
      <SettingsRow
        id="appearance"
        title={t("Appearance")}
        hint={t("System follows your phone's or computer's setting. The choice is kept only on this device.")}
      >
        <ThemeSwitch labelledBy="appearance-title" />
      </SettingsRow>
      {!demo && <AccountRows />}
    </SettingsGroup>
  );
}

/** What each person sets for themselves, view-only accounts included, and the wedding's colours for those who can edit. */
export function Settings() {
  const { canEdit, isMaster } = usePlanner();
  return (
    <section className="page-content" aria-labelledby="settings-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("ACCOUNT")}</p>
          <PageTitle id="settings-title">{t("Settings")}</PageTitle>
          <p className="page-description">{t("How the app looks, and how you sign in.")}</p>
        </div>
      </div>
      {canEdit && <WeddingSettings />}
      <OwnSettings />
      {isMaster && (
        <SettingsGroup
          id="app-settings"
          icon="settings"
          title={t("The whole app")}
          description={t("Only the master account sees this.")}
        >
          <AppContact />
          <SettingsRow
            id="api-reference"
            title={t("The app's API")}
            hint={t("Every request the app can answer, for programmers. In English.")}
          >
            {/* A full page load: the page has styles of its own. */}
            <a className="button button-secondary" href="/api-reference">
              {t("Open the API reference")}
            </a>
          </SettingsRow>
        </SettingsGroup>
      )}
      <PrivacyLink />
    </section>
  );
}
