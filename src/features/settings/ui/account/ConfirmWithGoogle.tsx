"use client";

import { ConfirmWithGoogleButton } from "@/features/accounts/ui/GoogleSignIn";
import { t } from "@/shared/i18n";
import { SettingsRow } from "@/shared/ui/SettingsRow";

/** Someone who only signs in with Google does so once more before choosing a password: a browser left signed in is not enough. */
export function ConfirmWithGoogle({ available }: { available: boolean }) {
  return (
    <SettingsRow
      id="choose-password"
      title={t("Choose a password")}
      hint={t("You have no password: you sign in with Google. To add one, first confirm with Google that it's you.")}
    >
      <ConfirmWithGoogleButton disabled={!available} />
    </SettingsRow>
  );
}
