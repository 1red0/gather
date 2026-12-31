import { t } from "@/shared/i18n";

import { Section } from "./Section";

/** How long everything is kept, and what stays in the browser. */
export function Keeping({ google }: { google: boolean }) {
  return (
    <>
      <Section title={t("How long it is kept")}>
        <ul>
          <li>
            {t(
              "An account: until you delete it in Settings, or until whoever runs the app deletes it. Your username stays in the history of the weddings you worked on.",
            )}
          </li>
          <li>
            {t(
              "A wedding, with its guests, suppliers and receipts: until its owner deletes it, by itself or together with their account, or until whoever runs the app deletes it.",
            )}{" "}
            {t(
              "One that its owner cancels is deleted once 30 days have passed, the next time someone opens the app. Until then its members can see it and download it.",
            )}
          </li>
          <li>
            {t(
              "A guest: until the couple deletes them, or until whoever brought them says on the invitation link that they no longer come. Everything about them is then deleted at once and for good, from the wedding's history too. If the couple mentioned them in a note or a task, that stays until they delete it.",
            )}
          </li>
          <li>
            {t(
              "An invitation to plan the wedding together: if whoever makes it writes who it is for, that name is kept until the link is used, stopped or expires. Whoever opens the link sees the username of the person who made it.",
            )}
          </li>
          <li>
            {t(
              "The history of a wedding also keeps what else was changed or deleted, so that it can be undone, until the wedding is deleted. You can ask for your data to be taken out of it sooner.",
            )}
          </li>
          <li>
            {t(
              "A removed receipt or photo: at least 30 days, or less when space runs out, unless it is deleted permanently. It goes the next time a file is added after that.",
            )}
          </li>
          <li>{t("Errors and speed measurements at Grafana Labs: 14 days.")}</li>
          <li>{t("Backup copies can hold deleted data for a while longer.")}</li>
        </ul>
      </Section>

      <Section title={t("What is kept in your browser")}>
        <p>{t("Only what the app needs or what you chose, so there is nothing to accept or refuse:")}</p>
        <ul>
          <li>{t("the cookie that keeps you signed in, for 30 days (gather_session);")}</li>
          {google && (
            <li>
              {t(
                "cookies for signing in with Google, for at most 30 minutes (gather_google_trip, gather_google_new, gather_google_confirmed);",
              )}
            </li>
          )}
          <li>
            {t(
              "the language, the light or dark theme, the currency, the wedding's colours and the app's look, for a year (gather.lang, gather.theme, gather.currency, gather.palette, gather.look);",
            )}
          </li>
          <li>{t("in each tab, the number of the wedding it shows, until you close the tab;")}</li>
          <li>
            {t(
              "how you last viewed the tables, until you clear it (gather.tablesView), and the invitation you are joining, until you close the tab (gather.joining).",
            )}
          </li>
          <li>
            {t(
              "once you have signed in, a small program that says so when there is no internet, until you clear the browser's data. It keeps nothing about you or the wedding.",
            )}
          </li>
        </ul>
      </Section>
    </>
  );
}
