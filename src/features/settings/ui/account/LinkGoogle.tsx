"use client";

import type { SubmitEvent } from "react";

import { GoogleMark } from "@/features/accounts/ui/GoogleSignIn";
import { api } from "@/shared/client/api";
import { failedWith } from "@/shared/client/error-text";
import { leaveFor } from "@/shared/client/leave";
import { useMarkedForm } from "@/shared/hooks/useMarkedForm";
import { t } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { MarkedField } from "@/shared/ui/MarkedField";

import { WRONG_PASSWORD } from "../../model/sign-in-methods";

/** Asks for the password, then goes to Google to pick the account to link. */
export function LinkGoogle({ available }: { available: boolean }) {
  const { form, busy, error, run, mark, refuse, clear, stateOf } = useMarkedForm<"google_password">();

  async function link(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get("google_password");
    if (!password) return refuse(t("Fill in the fields marked in red."), "google_password");
    clear();
    await run(async () => {
      const { url } = await api<{ url: string }>("/api/auth/google/link", {
        method: "POST",
        body: { current_password: password },
      }).catch((refused: unknown) => {
        if (failedWith(refused, WRONG_PASSWORD)) mark("google_password");
        throw refused;
      });
      await leaveFor(url);
    });
  }

  return (
    <form className="settings-form" method="post" noValidate ref={form} onSubmit={link}>
      <MarkedField
        {...stateOf("google_password")}
        label={t("Current password")}
        type="password"
        autoComplete="current-password"
      />
      <button className="button button-secondary" type="submit" disabled={busy || !available} aria-busy={busy}>
        <GoogleMark />
        {t("Link Google")}
      </button>
      <ErrorMessage error={error} />
    </form>
  );
}
