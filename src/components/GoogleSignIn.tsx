"use client";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useEffectEvent, useState } from "react";

import { api } from "@/lib/client/api";
import { t, tServer } from "@/lib/i18n";

import googleG from "./google-g.svg";
import { useToast } from "./Toast";

const GOOGLE_URL = "/api/auth/google";

/** Google's own mark, in the colours Google asks for. */
export function GoogleMark() {
  return <Image className="google-mark" src={googleG} alt="" width={18} height={18} unoptimized />;
}

/** Below the form's own button: the other way in. A plain link, as it leaves for Google's site. */
export function GoogleButton() {
  return (
    <>
      <p className="login-or">
        <span>{t("or")}</span>
      </p>
      <a
        className="button button-secondary login-google"
        href={GOOGLE_URL}
        // The page is the same for everyone, so where to go afterwards is only known in the browser.
        onClick={({ currentTarget }) => {
          const next = new URLSearchParams(window.location.search).get("next");
          currentTarget.href = next ? `${GOOGLE_URL}?${new URLSearchParams({ next })}` : GOOGLE_URL;
        }}
      >
        <GoogleMark />
        {t("Continue with Google")}
      </a>
    </>
  );
}

/** For someone without a password: shows Google once more that it's them, and comes back to Settings. */
export function ConfirmWithGoogleButton({ disabled = false }: { disabled?: boolean }) {
  const showToast = useToast();
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    try {
      const { url } = await api<{ url: string }>("/api/auth/google/confirm", { method: "POST" });
      window.location.assign(url);
    } catch (error) {
      showToast(tServer((error as Error).message), true);
      setBusy(false);
    }
  }

  return (
    <button
      className="button button-secondary"
      type="button"
      onClick={confirm}
      disabled={busy || disabled}
      aria-busy={busy}
    >
      <GoogleMark />
      {t("Confirm with Google")}
    </button>
  );
}

/** What went wrong at Google, from the `?google=` the server sends the browser back with; null when nothing did. */
export function googleProblem(result: string | null): string | null {
  switch (result) {
    case "cancelled":
      return t("You left Google before finishing. Nothing changed.");
    case "unverified":
      return t("Google hasn't verified this account's email address yet. Verify it with Google, then try again.");
    case "taken":
      return t(
        "This Google account can't be linked: it or its email already belongs to another Gather account, or yours has another one linked.",
      );
    case "other":
      return t("That isn't the Google account linked to your account. Choose the linked one.");
    case "blocked":
      return t("This account is blocked. Ask whoever runs the app.");
    case "busy":
      return t("Too many attempts from your network. Please wait a few minutes and try again.");
    case "failed":
      return t("Signing in with Google didn't work. Try again.");
    default:
      return null;
  }
}

/** Tells the page the `?google=` in its address (null when there is none), once it runs in the browser. */
export function GoogleResult({ onRead }: { onRead: (result: string | null) => void }) {
  // The address isn't known while the page is prerendered: only this part waits for it.
  return (
    <Suspense fallback={null}>
      <ReadResult onRead={onRead} />
    </Suspense>
  );
}

function ReadResult({ onRead }: { onRead: (result: string | null) => void }) {
  const result = useSearchParams().get("google");
  const tell = useEffectEvent(onRead);
  useEffect(() => tell(result), [result]);
  return null;
}
