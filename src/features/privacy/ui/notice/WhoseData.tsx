import { t } from "@/shared/i18n";

import { Section } from "./Section";

/** What is kept about each kind of person, and why. */
export function WhoseData({ google }: { google: boolean }) {
  return (
    <>
      <Section title={t("If you have an account")}>
        <ul>
          <li>{t("Your username, your email, and your password in a form nobody can read.")}</li>
          {google && (
            <li>
              {t(
                "If you use Google to sign in: your Google account's email and its number at Google. Gather asks Google for nothing else.",
              )}
            </li>
          )}
          <li>
            {t(
              "When you made the account, when you last signed in, whether and since when it is blocked, and which weddings you are part of.",
            )}
          </li>
          <li>{t("What you change in a wedding: the history shows its members who changed what, and when.")}</li>
        </ul>
        <p>
          {t(
            "The username, the email and a password or a Google account are needed to give you an account; without them you can't have one. The legal basis is the agreement to give you the service you asked for (GDPR, article 6(1)(b)).",
          )}
        </p>
      </Section>

      <Section title={t("If you are a guest")}>
        <p>
          {t(
            "The couple writes down your name and, if they want, your phone number, your side of the family, your table, the places you are invited to, allergies or a diet, a gift and notes. If you answer through your invitation link, Gather also keeps:",
          )}
        </p>
        <ul>
          <li>{t("whether you come, and to which places, the religious ceremony included;")}</li>
          <li>
            {t(
              "your menu and, if you write them, your allergies or diet, and the name, menu and allergies or diet of whoever comes with you;",
            )}
          </li>
          <li>{t("how many children come with you and their menus, without their names;")}</li>
          <li>{t("your message to the couple, and when you answered.")}</li>
        </ul>
        <p>
          {t(
            "You don't have to use the link: you can tell the couple your answer directly. If you name someone who comes with you, please let them know. Write about health, such as an allergy, only if you agree that the couple keeps it and tells the restaurant (GDPR, article 9(2)(a)). You can take it out on your link, or ask the couple to delete it.",
          )}
        </p>
        <p>
          {t(
            "The legal basis is the legitimate interest of the couple in organising their wedding and knowing who comes (GDPR, article 6(1)(f)).",
          )}
        </p>
      </Section>

      <Section title={t("If you are a supplier")}>
        <p>
          {t(
            "The couple can keep the contact details, prices, payments, receipts and photos of the places and suppliers they work with, for the same legitimate interest.",
          )}
        </p>
      </Section>
    </>
  );
}
