import { t } from "@/shared/i18n";

import { Section } from "./Section";

/** What the app is, and who answers for the data. */
export function Responsibility({ controller, email }: { controller: string | null; email: string | null }) {
  return (
    <>
      <Section title={t("In short")}>
        <ul>
          <li>
            {t(
              "Gather is an app for planning weddings. It uses your data only for that, and to keep the app safe and working.",
            )}
          </li>
          <li>{t("Your data is never sold and never used for advertising.")}</li>
          <li>{t("You can ask to see your data, correct it or have it deleted.")}</li>
        </ul>
      </Section>

      <Section title={t("Who is responsible")}>
        <p>
          {controller
            ? t("Gather is run by {name}, who is responsible for the accounts and for how the app works.", {
                name: controller,
              })
            : t("Whoever runs this app is responsible for the accounts and for how the app works.")}{" "}
          {email ? (
            <>
              {t("Write to them at:")} <a href={`mailto:${email}`}>{email}</a>.
            </>
          ) : (
            t("If you don't know how to reach them, ask the couple who invited you.")
          )}
        </p>
        <p>
          {t(
            "The couple, and the people who plan the wedding with them, decide which guests and suppliers they write down and what they do with that data. Gather keeps it for them. If you are a guest, it is quickest to ask the couple.",
          )}
        </p>
      </Section>
    </>
  );
}
