"use client";

import { useHydrated } from "@/shared/hooks/useHydrated";
import { t } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { MarkedField } from "@/shared/ui/MarkedField";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { SaveButton } from "@/shared/ui/SaveButton";
import { SettingsRow } from "@/shared/ui/SettingsRow";
import { useToast } from "@/shared/ui/Toast";

import { usePasswordForm } from "../../hooks/usePasswordForm";

function textsFor(hasPassword: boolean, username: string) {
  if (hasPassword)
    return {
      title: t("Change password"),
      hint: t(
        "You stay signed in here. Every other device using this account is signed out and needs the new password.",
      ),
      action: t("Change password"),
      saved: t("Password changed. Other devices were signed out."),
    };
  return {
    title: t("Choose a password"),
    hint: t(
      "You can then also sign in with your username, {username}, and this password. Your other devices are signed out.",
      { username },
    ),
    action: t("Save password"),
    saved: t("Password saved. Other devices were signed out."),
  };
}

/** Changes the password, or sets the first one of someone who signs in with Google. */
export function ChangePassword({ hasPassword, onSaved }: { hasPassword: boolean; onSaved: () => void }) {
  const showToast = useToast();
  const hydrated = useHydrated();
  const username = usePlanner().username ?? "";
  const texts = textsFor(hasPassword, username);
  const { form, busy, error, save, stateOf } = usePasswordForm(hasPassword, () => {
    showToast(texts.saved);
    onSaved();
  });

  return (
    <SettingsRow id="change-password" title={texts.title} hint={texts.hint}>
      {/* As on the sign-in form: the button waits for the page's script, and
          method="post" keeps the passwords out of the address even then. */}
      <form className="settings-form" method="post" noValidate ref={form} onSubmit={save}>
        {/* Tells password managers which account to update. */}
        <input name="username" type="text" autoComplete="username" value={username} readOnly hidden />
        {hasPassword && (
          <MarkedField
            {...stateOf("current_password")}
            label={t("Current password")}
            type="password"
            autoComplete="current-password"
          />
        )}
        <MarkedField
          {...stateOf("new_password")}
          label={t("New password")}
          hint={t("At least 10 characters.")}
          type="password"
          autoComplete="new-password"
        />
        <MarkedField
          {...stateOf("repeat_password")}
          label={t("Repeat the new password")}
          type="password"
          autoComplete="new-password"
        />
        <SaveButton saving={busy} disabled={!hydrated} label={texts.action} />
        <ErrorMessage error={error} />
      </form>
    </SettingsRow>
  );
}
