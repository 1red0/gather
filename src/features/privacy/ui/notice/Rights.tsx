import { t } from "@/shared/i18n";

import { Section } from "./Section";

const AUTHORITY = "https://www.dataprotection.ro/";

/** What anyone may ask for, and of whom. */
export function Rights({ email }: { email: string | null }) {
  return (
    <>
      <Section title={t("What you can ask for")}>
        <p>{t("You have the right to:")}</p>
        <ul>
          <li>{t("see your data and get a copy of it, also in a form you can take to another service;")}</li>
          <li>{t("have it corrected or deleted;")}</li>
          <li>{t("limit how it is used, or object to it;")}</li>
          <li>{t("complain to the authority.")}</li>
        </ul>
        <p>
          {email
            ? t("Write to the address above, or to the couple if you are a guest. You get an answer within a month.")
            : t("Ask whoever runs the app, or the couple if you are a guest. You get an answer within a month.")}
        </p>
        <p>
          {t(
            "In Romania the authority is the National Supervisory Authority for Personal Data Processing (ANSPDCP), B-dul G-ral. Gheorghe Magheru 28-30, Bucharest:",
          )}{" "}
          <a href={AUTHORITY} target="_blank" rel="noopener noreferrer">
            www.dataprotection.ro
          </a>
          .
        </p>
        <p>{t("Gather makes no decisions about you by automated means.")}</p>
      </Section>
    </>
  );
}
