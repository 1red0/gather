"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { api } from "@/lib/client/api";
import { showAppearance } from "@/lib/client/theme";
import type { Invitation } from "@/lib/domain/invites";
import type { OpenedWedding } from "@/lib/domain/weddings";
import { locale, t, tServer } from "@/lib/i18n";

import { CardDecor } from "./Look";
import { QuickSwitches } from "./QuickSwitches";

const WHAT_THEY_MAY: Record<Invitation["role"], string> = {
  admin: "As an admin you can change everything and manage members.",
  editor: "As an editor you can change everything in the plan.",
  viewer: "As a viewer you can see everything, without changing it.",
};

/** The invitation someone went to sign in or up for from this tab: coming back, they join without another tap. */
const JOINING = "gather.joining";

/** What an invite link opens: which wedding, and signing in, signing up or joining it. */
export function InviteCard() {
  const { token } = useParams<{ token: string }>();
  const url = `/api/invite/${encodeURIComponent(token)}`;
  const next = `?next=${encodeURIComponent(`/invite/${token}`)}`;
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const join = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const { palette, look, lettering, material } = await api<OpenedWedding>(url, { method: "POST" });
      showAppearance(palette, look, lettering, material);
      // A full page load, so nothing of a wedding that was open stays on the screen.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/dashboard");
    } catch (failure) {
      setError(tServer((failure as Error).message));
      setBusy(false);
    }
  }, [url]);

  useEffect(() => {
    let cancelled = false;
    api<Invitation>(url)
      .then((loaded) => {
        if (cancelled) return;
        setInvitation(loaded);
        const joining = sessionStorage.getItem(JOINING) === token;
        if (!loaded.username) return;
        sessionStorage.removeItem(JOINING);
        if (joining && !loaded.joined) void join();
      })
      .catch((failure) => !cancelled && setError(tServer((failure as Error).message)));
    return () => {
      cancelled = true;
    };
  }, [url, token, join]);

  const remember = () => sessionStorage.setItem(JOINING, token);

  async function switchAccount() {
    setBusy(true);
    try {
      await api("/api/auth/logout", { method: "POST" });
      remember();
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/login${next}`);
    } catch (failure) {
      setError(tServer((failure as Error).message));
      setBusy(false);
    }
  }

  return (
    <section className="login-card" aria-labelledby="invite-title" aria-busy={busy}>
      <CardDecor />
      <QuickSwitches className="card-switches" />
      <div className="brand login-brand">
        <span className="brand-mark" aria-hidden="true">
          G
        </span>
        <span className="brand-name">
          gather<span>.</span>
        </span>
      </div>
      <p className="eyebrow">{t("YOU ARE INVITED")}</p>
      <h1 id="invite-title">
        {invitation ? invitation.wedding : error ? t("This link doesn't work") : t("Opening the invitation...")}
      </h1>
      {invitation && (
        <p className="page-description">
          {t("You were invited to help plan this wedding.")} {t(WHAT_THEY_MAY[invitation.role])}
        </p>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {!invitation ? (
        error && (
          <Link className="button button-secondary login-submit" href="/dashboard">
            {t("Open Gather")}
          </Link>
        )
      ) : invitation.joined ? (
        <>
          <p className="inline-notice">
            {t("You can already open this wedding as {name}. The link still works for someone else.", {
              name: invitation.username!,
            })}
          </p>
          <Link className="button button-primary login-submit" href="/weddings">
            {t("Go to your weddings")}
          </Link>
        </>
      ) : invitation.username ? (
        <>
          <button className="button button-primary login-submit" type="button" disabled={busy} onClick={join}>
            {busy ? t("Joining...") : t("Join as {name}", { name: invitation.username })}
          </button>
          <button className="button button-secondary" type="button" disabled={busy} onClick={switchAccount}>
            {t("Use another account")}
          </button>
        </>
      ) : (
        <>
          <Link className="button button-primary login-submit" href={`/sign-up${next}`} onClick={remember}>
            {t("Create an account")}
          </Link>
          <Link className="button button-secondary" href={`/login${next}`} onClick={remember}>
            {t("I already have an account")}
          </Link>
        </>
      )}
      {invitation && !invitation.joined && (
        <p className="login-note">
          {t("The link works once, until {date}.", {
            date: new Date(invitation.expires_at).toLocaleDateString(locale()),
          })}
        </p>
      )}
    </section>
  );
}
