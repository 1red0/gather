"use client";

import dynamic from "next/dynamic";

import { useLoaded } from "@/shared/hooks/useLoaded";
import { t } from "@/shared/i18n";
import { Loading } from "@/shared/ui/Loading";

/** Megabytes of script: only this page loads it, once the server has said that this account may read it. */
const ScalarReference = dynamic(() => import("./ScalarReference").then((file) => file.ScalarReference), {
  ssr: false,
  loading: () => <Waiting error={null} />,
});

function Waiting({ error, onRetry }: { error: string | null; onRetry?: () => void }) {
  return (
    <div className="api-reference-waiting">
      <Loading error={error} {...(onRetry && { onRetry })} />
    </div>
  );
}

/** Every endpoint of the API, to look up and search. Only for the master account. */
export function ApiReference() {
  const { data: definition, error, reload } = useLoaded<Record<string, unknown>>("/api/v1/definition");
  return (
    <>
      <nav className="api-reference-bar" aria-label={t("Back to the app")}>
        {/* A full page load, so that Scalar's styles don't stay behind on the app's own pages. */}
        <a href="/settings">
          <span aria-hidden="true">←</span> {t("Settings")}
        </a>
      </nav>
      {definition ? <ScalarReference definition={definition} /> : <Waiting error={error} onRetry={reload} />}
    </>
  );
}
