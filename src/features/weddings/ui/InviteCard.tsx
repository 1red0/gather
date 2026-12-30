"use client";

import { CardBrand } from "@/shared/ui/BrandName";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect } from "react";

import { api } from "@/shared/client/api";
import { showAppearance } from "@/shared/appearance/theme";
import type { Invitation } from "@/shared/domain/invites";
import type { OpenedWedding } from "@/shared/domain/weddings";
import { locale, t } from "@/shared/i18n";
import { leaveFor } from "@/shared/client/leave";

import { CardDecor } from "@/shared/appearance/Look";
import { QuickSwitches } from "@/shared/appearance/QuickSwitches";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { useAction } from "@/shared/hooks/useAction";
import { useLoaded } from "@/shared/hooks/useLoaded";

const WHAT_THEY_MAY: Record<Invitation["role"], string> = {
  admin: "As an admin you can change everything and manage members.",
  editor: "As an editor you can change everything in the plan.",
  viewer: "As a viewer you can see everything, without changing it.",
};

/** The invitation someone went to sign in or up for from this tab: coming back, they join without another tap. */
const JOINING = "gather.joining";

function titleOf(invitation: Invitation | null, error: string | null): string {
  if (invitation) return invitation.used ? t("You are already in this wedding") : invitation.wedding;
  return error ? t("This link doesn't work") : t("Opening the invitation...");
}

function About({ used, wedding, role, from }: Invitation) {
  const invited = from
    ? t("{name} invites you to help plan this wedding.", { name: from })
    : t("You were invited to help plan this wedding.");
  return <p className="page-description">{used ? wedding : `${invited} ${t(WHAT_THEY_MAY[role])}`}</p>;
}

/** What they can do with the invitation: join, or first sign in or up; nothing more for one who is in already. */
function NextSteps({
  invitation: { username, joined, used },
  next,
  busy,
  onJoin,
  onSwitch,
  onLeave,
}: {
  invitation: Invitation;
  /** Brings them back here after signing in. */
  next: string;
  busy: boolean;
  onJoin: () => void;
  onSwitch: () => void;
  /** They go to sign in or up. */
  onLeave: () => void;
}) {
  if (!username)
    return (
      <>
        <Link className="button button-primary login-submit" href={`/sign-up${next}`} onClick={onLeave}>
          {t("Create an account")}
        </Link>
        <Link className="button button-secondary" href={`/login${next}`} onClick={onLeave}>
          {t("I already have an account")}
        </Link>
      </>
    );
  if (joined)
    return (
      <>
        <p className="inline-notice">
          {used
            ? t("You joined with this link as {name}. Next time you can open Gather directly.", { name: username })
            : t("You can already open this wedding as {name}. The link still works for someone else.", {
                name: username,
              })}
        </p>
        <Link className="button button-primary login-submit" href="/weddings">
          {t("Go to your weddings")}
        </Link>
      </>
    );
  return (
    <>
      <button className="button button-primary login-submit" type="button" disabled={busy} onClick={onJoin}>
        {busy ? t("Joining...") : t("Join as {name}", { name: username })}
      </button>
      <button className="button button-secondary" type="button" disabled={busy} onClick={onSwitch}>
        {t("Use another account")}
      </button>
    </>
  );
}

/** Who is signed in here; refused when nobody is, which is no reason to leave the page. */
const whoIsHere = () => api<{ username: string }>("/api/auth/me", { redirectOn401: false });

/** A link that doesn't work: whoever used it before finds their wedding here, once they are signed in. */
function BrokenLink({ next }: { next: string }) {
  const { data: session, error } = useLoaded(whoIsHere);
  if (!session && !error) return null;
  return (
    <>
      <p className="page-description">
        {t("Did you join a wedding with this link before? Then you don't need a new one.")}
      </p>
      <Link className="button button-primary login-submit" href={session ? "/weddings" : `/login${next}`}>
        {session ? t("Go to your weddings") : t("Sign in")}
      </Link>
    </>
  );
}

/** What an invite link opens: which wedding, and signing in, signing up or joining it. */
export function InviteCard() {
  const { token } = useParams<{ token: string }>();
  const url = `/api/invite/${encodeURIComponent(token)}`;
  const next = `?next=${encodeURIComponent(`/invite/${token}`)}`;
  const { data: invitation, error: gone } = useLoaded<Invitation>(url);
  const { busy, error: refused, run } = useAction();
  const error = gone ?? refused;

  const join = useCallback(
    () =>
      run(async () => {
        const { palette, look, lettering, material } = await api<OpenedWedding>(url, { method: "POST" });
        showAppearance(palette, look, lettering, material);
        await leaveFor("/dashboard");
      }),
    [run, url],
  );

  useEffect(() => {
    if (!invitation?.username) return;
    const joining = sessionStorage.getItem(JOINING) === token;
    sessionStorage.removeItem(JOINING);
    if (joining && !invitation.joined) void join();
  }, [invitation, token, join]);

  const remember = () => sessionStorage.setItem(JOINING, token);

  const switchAccount = () =>
    run(async () => {
      await api("/api/auth/logout", { method: "POST" });
      remember();
      await leaveFor(`/login${next}`);
    });

  return (
    <section className="login-card" aria-labelledby="invite-title" aria-busy={busy}>
      <CardDecor />
      <QuickSwitches className="card-switches" />
      <CardBrand />
      <p className="eyebrow">{t("YOU ARE INVITED")}</p>
      <h1 id="invite-title">{titleOf(invitation, error)}</h1>
      {invitation && <About {...invitation} />}
      <ErrorMessage error={error} />
      {error && !invitation && <BrokenLink next={next} />}
      {invitation && (
        <NextSteps
          invitation={invitation}
          next={next}
          busy={busy}
          onJoin={join}
          onSwitch={switchAccount}
          onLeave={remember}
        />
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
