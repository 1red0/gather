"use client";

import { GoogleMark, googleProblem, GoogleResult } from "@/features/accounts/ui/GoogleSignIn";
import { api } from "@/shared/client/api";
import { useToastAction } from "@/shared/hooks/useAction";
import { t } from "@/shared/i18n";
import { SettingsRow } from "@/shared/ui/SettingsRow";
import { useToast } from "@/shared/ui/Toast";

import type { SignInMethods } from "../../model/sign-in-methods";
import { LinkGoogle } from "./LinkGoogle";

/** The linked Google account, and the button that unlinks it. */
function LinkedGoogle({ methods, onUnlinked }: { methods: SignInMethods; onUnlinked: () => void }) {
  const showToast = useToast();
  const { busy, run } = useToastAction();

  const unlink = () =>
    run(async () => {
      await api("/api/auth/google/link", { method: "DELETE" });
      onUnlinked();
      showToast(t("Google account unlinked."));
    });

  return (
    <div className="settings-form">
      <p className="google-account">
        <GoogleMark />
        <span>{methods.email}</span>
      </p>
      <button
        className="button button-secondary"
        type="button"
        onClick={unlink}
        disabled={busy || !methods.has_password}
        aria-busy={busy}
      >
        {t("Unlink Google")}
      </button>
    </div>
  );
}

function hintFor({ linked, has_password }: SignInMethods) {
  if (!linked) return t("Link your Google account to sign in without a password. Your password keeps working too.");
  return has_password
    ? t("You can sign in with this Google account or with your password.")
    : t("This is the only way you sign in. To unlink it, choose a password first.");
}

/** Linking a Google account, to sign in without the password, and unlinking it. */
export function GoogleAccount({ methods, onUnlinked }: { methods: SignInMethods; onUnlinked: () => void }) {
  const showToast = useToast();

  /** Back from Google: says how it went, once. */
  function tellResult(result: string | null) {
    if (result === null) return;
    const problem = googleProblem(result);
    if (problem) showToast(problem, true);
    else if (result === "linked") showToast(t("Google account linked. You can sign in with it from now on."));
    else if (result === "confirmed")
      showToast(t("Google confirmed it's you. You can now choose a password or delete your account."));
    window.history.replaceState(null, "", window.location.pathname);
  }

  return (
    <SettingsRow id="google" title={t("Sign in with Google")} hint={hintFor(methods)}>
      <GoogleResult onRead={tellResult} />
      {methods.linked ? (
        <LinkedGoogle methods={methods} onUnlinked={onUnlinked} />
      ) : (
        <LinkGoogle available={methods.available} />
      )}
    </SettingsRow>
  );
}
