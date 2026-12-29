"use client";

import { useState } from "react";

import { locale, t } from "@/shared/i18n";

/** Under the name of someone who still uses a temporary password. */
export function PasswordNote({ expiresAt }: { expiresAt: number | null }) {
  // The page is open for minutes; the moment it loaded is close enough.
  const [now] = useState(() => Date.now());
  if (expiresAt === null) return null;
  if (expiresAt <= now) return <small className="is-expired">{t("Temporary password expired")}</small>;
  return (
    <small>
      {t("Temporary password, works until {date}", { date: new Date(expiresAt).toLocaleDateString(locale()) })}
    </small>
  );
}
