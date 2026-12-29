"use client";

import { LanguageProvider } from "@/components/Language";
import { PageCrashed } from "@/components/PageProblem";

import "./globals.css";

/** For an error in the root layout itself, which this replaces: so it brings its own document and styles. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="ro">
      <head>
        <title>Gather</title>
      </head>
      <body>
        <LanguageProvider>
          <PageCrashed error={error} retry={retry} />
        </LanguageProvider>
      </body>
    </html>
  );
}
