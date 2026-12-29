"use client";

import { askToInstall, useWayToInstall } from "@/shared/client/installed";
import { t } from "@/shared/i18n";
import { SettingsRow } from "@/shared/ui/SettingsRow";

/** How to put the app on this device; nothing once it is there. */
export function InstallApp() {
  const way = useWayToInstall();
  if (!way) return null;
  return (
    <SettingsRow
      id="install-app"
      title={t("Gather as an app")}
      hint={t("Opens from its own icon, without the browser's bars. It needs the internet, as it does here.")}
    >
      {way === "button" && (
        <button className="button button-secondary" type="button" onClick={askToInstall}>
          {t("Install the app")}
        </button>
      )}
      {way === "iphone" && (
        <p className="settings-steps">
          {t(
            "Tap the browser's Share button, then “Add to Home Screen”. The first time you open the app from there, sign in again.",
          )}
        </p>
      )}
      {way === "menu" && (
        <p className="settings-steps">
          {t(
            "Look in the browser's menu for “Install” or “Add to Home screen”; in Safari on a Mac, for “Add to Dock”.",
          )}
        </p>
      )}
    </SettingsRow>
  );
}
