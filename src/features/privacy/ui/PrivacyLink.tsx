"use client";

import { t } from "@/shared/i18n";

/** Goes under every form where people give their data. In a new tab, so what they have typed stays. */
export function PrivacyLink() {
  return (
    <p className="privacy-link">
      <a href="/privacy" target="_blank" rel="noopener">
        {t("Your data and privacy (GDPR)")}
      </a>
    </p>
  );
}
