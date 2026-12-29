"use client";

import { ApiReferenceReact } from "@scalar/api-reference-react";
import "@scalar/api-reference-react/style.css";
import { useState } from "react";

/**
 * Scalar only shows the definition here. Everything of its own that would write to scalar.com or an AI
 * service, or keep something in the browser, is off: the privacy notice names neither. So is sending
 * requests, which would change a real wedding.
 */
const ONLY_READING = {
  hideTestRequestButton: true,
  hideClientButton: true,
  hideOpenInAiLinks: true,
  hideDarkModeToggle: true,
  showDeveloperTools: "never",
  agent: { disabled: true },
  mcp: { disabled: true },
  telemetry: false,
  persistAuth: false,
  persistSelectedClient: false,
} as const;

export function ScalarReference({ definition }: { definition: Record<string, unknown> }) {
  // One object for the page's whole life: a new one would draw the reference again.
  const [configuration] = useState(() => ({
    ...ONLY_READING,
    content: definition,
    servers: [{ url: window.location.origin }],
    theme: "none" as const,
    forceDarkModeState: document.documentElement.dataset.theme === "dark" ? ("dark" as const) : ("light" as const),
    setPageTitle: () => document.title,
  }));
  return (
    // The API is in English, whatever language the app is in.
    <main lang="en">
      <ApiReferenceReact configuration={configuration} />
    </main>
  );
}
