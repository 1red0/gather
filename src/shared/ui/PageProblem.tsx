"use client";

import { useEffect, type ReactNode } from "react";

import { t } from "@/shared/i18n";

import { SignInDecor } from "@/shared/appearance/Look";

/** The card shown in place of a page that can't be. */
function ProblemCard({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <main className="login-page">
      <SignInDecor />
      <div className="login-card">
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="page-description">{description}</p>
        {children}
      </div>
    </main>
  );
}

/** An address nothing is at. The home page takes whoever is signed in to their wedding. */
export function PageNotFound() {
  return (
    <ProblemCard
      eyebrow={t("PAGE NOT FOUND")}
      title={t("This page doesn't exist")}
      description={t("The address may be mistyped, or the page may have moved.")}
    >
      {/* A full page load, so nothing is left of the page that wasn't there. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a className="button button-primary" href="/">
        {t("To the home page")}
      </a>
      <a className="button button-secondary" href="/demo/dashboard">
        {t("Try the demo")}
      </a>
    </ProblemCard>
  );
}

/** A page that failed while it was being shown. */
export function PageCrashed({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    // React keeps an error it caught to itself; this passes it on to the monitoring (Monitoring.tsx).
    window.reportError(error);
  }, [error]);
  return (
    <ProblemCard
      eyebrow={t("SOMETHING WENT WRONG")}
      title={t("This page couldn't be shown")}
      description={t("What is saved is safe. Try again; if it keeps happening, reload the page.")}
    >
      <button className="button button-primary" type="button" onClick={retry}>
        {t("Try again")}
      </button>
    </ProblemCard>
  );
}
