import { t } from "@/shared/i18n";

import { Section } from "./Section";

/** What is kept so that the app stays safe and working, and who sees any of it. */
export function Safety({ google }: { google: boolean }) {
  return (
    <>
      <Section title={t("To keep the app safe and working")}>
        <ul>
          <li>
            {t(
              "Your network (IP) address, when a sign-in or a link fails or when you make an account or change its email or username, so that nobody can keep guessing passwords and links. It is deleted once it is more than a day old, the next time such an attempt is recorded.",
            )}
          </li>
          <li>
            {t(
              "Visits and page speed: the page, the country or city, the browser and the type of device, without cookies. The code in invitation links is taken out.",
            )}
          </li>
          <li>
            {t(
              "Errors, page speed and how long requests take: the kind of page, the browser, the operating system, the type of device, the time, the number of the wedding and a random number for the visit, forgotten when the page is closed or reloaded. Names, emails, phone numbers and the codes in links are taken out.",
            )}
          </li>
        </ul>
        <p>{t("The legal basis is the legitimate interest in a safe app that works well (GDPR, article 6(1)(f)).")}</p>
      </Section>

      <Section title={t("Who can see the data")}>
        <ul>
          <li>
            {t(
              "The members of a wedding see its plan, its guests included. Receipts are seen only by those the couple allows. Members can download the lists, or the whole plan at once with the receipts they may see, and give a supplier what it needs, such as the number of menus, or who has an allergy or a diet.",
            )}
          </li>
          <li>
            {t(
              "Whoever runs the app can open any wedding and account, for example to help or to fix a problem. Nobody can read passwords.",
            )}
          </li>
          <li>
            {t(
              "Whoever has an invitation link sees the names and answers on that invitation, the couple's names, and what the couple wrote for their guests, so don't pass yours on.",
            )}
          </li>
        </ul>
        <p>{t("These companies process data for the app:")}</p>
        <ul>
          <li>{t("Vercel: runs the app, keeps receipts and photos, and measures visits and page speed;")}</li>
          <li>{t("Neon: keeps the database, in Frankfurt, Germany;")}</li>
          <li>{t("Grafana Labs: receives the errors and the speed measurements, in the United States.")}</li>
        </ul>
        {google && (
          <p>
            {t(
              "If you sign in with Google, Google learns that you use Gather and handles that under its own privacy policy.",
            )}
          </p>
        )}
        <p>
          {t(
            "When the couple sends an invitation with WhatsApp, WhatsApp receives the guest's phone number, if the couple wrote it down, and the message with the link, and handles them under its own privacy policy.",
          )}
        </p>
        <p>
          {t(
            "When a member follows the wedding's calendar in another app, such as Google Calendar, that app receives the wedding's name, days and places, the tasks left and what is still to be paid, without amounts, and handles them under its own privacy policy. Whoever has that link sees the same.",
          )}
        </p>
        <p>
          {t(
            "These are American companies, so some data can reach the United States. It is then protected by the EU-U.S. Data Privacy Framework or by the European Commission's standard contractual clauses.",
          )}
        </p>
      </Section>
    </>
  );
}
