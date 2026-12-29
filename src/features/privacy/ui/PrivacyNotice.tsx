"use client";

import { useId, type ReactNode } from "react";

import { formatDate } from "@/shared/client/format";
import { t } from "@/shared/i18n";

import { QuickSwitches } from "@/shared/appearance/QuickSwitches";

/**
 * The day the text below last changed. AGENTS.md ("Privacy notice") says when
 * it has to change, and that Andrei approves every change.
 */
const UPDATED = "2026-12-28";

const AUTHORITY = "https://www.dataprotection.ro/";

/** What the app does with personal data: only what it really does. */
export function PrivacyNotice({
  controller,
  email,
  google,
}: {
  /** Who answers for the data, by name. */
  controller: string | null;
  /** Where to write to them. */
  email: string | null;
  /** Whether people can sign in with Google here. */
  google: boolean;
}) {
  return (
    <main className="login-page">
      <article className="login-card privacy-card">
        <QuickSwitches className="card-switches" />
        <div className="brand login-brand">
          <span className="brand-mark" aria-hidden="true">
            G
          </span>
          <span className="brand-name">
            gather<span>.</span>
          </span>
        </div>
        <p className="eyebrow">{t("YOUR DATA")}</p>
        <h1>{t("Data and privacy")}</h1>
        <p className="page-description">
          {t(
            "What Gather knows about you, what it is used for and what you can ask for, under the General Data Protection Regulation (GDPR).",
          )}
        </p>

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
              "The couple writes down your name and, if they want, your phone number, your side of the family, your table, the places you are invited to, a gift and notes. If you answer through your invitation link, Gather also keeps:",
            )}
          </p>
          <ul>
            <li>{t("whether you come, and to which places, the religious ceremony included;")}</li>
            <li>{t("your menu, and the name and menu of whoever comes with you;")}</li>
            <li>{t("how many children come with you and their menus, without their names;")}</li>
            <li>{t("your message to the couple, and when you answered.")}</li>
          </ul>
          <p>
            {t(
              "You don't have to use the link: you can tell the couple your answer directly. If you name someone who comes with you, please let them know. Write about health, such as an allergy, only if you want the couple to know it.",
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
          <p>
            {t("The legal basis is the legitimate interest in a safe app that works well (GDPR, article 6(1)(f)).")}
          </p>
        </Section>

        <Section title={t("Who can see the data")}>
          <ul>
            <li>
              {t(
                "The members of a wedding see its plan, its guests included. Receipts are seen only by those the couple allows. Members can download lists and give a supplier what it needs, such as the number of menus.",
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
              "These are American companies, so some data can reach the United States. It is then protected by the EU-U.S. Data Privacy Framework or by the European Commission's standard contractual clauses.",
            )}
          </p>
        </Section>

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
              )}
            </li>
            <li>
              {t(
                "A guest: until the couple deletes them, or until whoever brought them says on the invitation link that they no longer come. Everything about them is then deleted at once and for good, from the wedding's history too. If the couple mentioned them in a note or a task, that stays until they delete it.",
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

        <p className="login-note">{t("Last changed on {date}.", { date: formatDate(UPDATED) })}</p>
      </article>
    </main>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  );
}
