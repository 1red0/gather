import type { ReactNode } from "react";

import { translator, type Lang } from "@/shared/i18n";

import { HomeAppearance, Screen, type Shown } from "./HomeAppearance";
import { InvitationGallery, PlayingInvitation } from "./HomeInvitations";
import { PageLanguage } from "@/shared/appearance/Language";
import { EmptyArt, MenuDecor, NumberArt, SignInDecor } from "@/shared/appearance/Look";

import "./home.css";

/*
 * The public home page, in the language of its address ("/" Romanian, "/en"
 * English). The server writes all of its text. Everything on it is invented,
 * and it says only what the app does (AGENTS.md, "Search engines and link previews").
 */

type Say = (text: string) => string;

function Feature({
  page,
  lang,
  alt,
  title,
  action,
  children,
}: {
  page: Shown;
  lang: Lang;
  alt: string;
  title: string;
  action: string;
  children: ReactNode;
}) {
  return (
    <article className="home-feature">
      <div>
        <h3>{title}</h3>
        {children}
        <p>
          <a className="home-link" href={`/demo/${page}`}>
            {action}
          </a>
        </p>
      </div>
      <div className="home-window">
        <Screen page={page} lang={lang} alt={alt} />
      </div>
    </article>
  );
}

const everythingElse = (t: Say): Array<[title: string, text: string]> => [
  [
    t("Church, City Hall, restaurant"),
    t("Each place has its own date, time and guests. Everyone sees on their invitation only where they are invited."),
  ],
  [t("Children and plus-ones"), t("Your guests say how many children come, what they eat, and who they bring.")],
  [
    t("Vendors"),
    t("Venues, attire, decor, music, photo and video: prices, contact details, payments and the next due date."),
  ],
  [
    t("RON and EUR"),
    t(
      "Write each price in the currency you owe it in and see everything in either, at the National Bank of Romania's rate.",
    ),
  ],
  [t("Receipts"), t("Keep the photo or the PDF of a receipt next to the payment it is for.")],
  [t("PDFs to print or send"), t("The guest list, the seating with the room plan, and the budget.")],
  [
    t("Together, each with their own account"),
    t(
      "Invite your partner, your parents or your godparents with a link. You choose who can change things and who only looks.",
    ),
  ],
  [t("History"), t("See who changed what, and take a change back.")],
  [
    t("The look you like"),
    t("Four sets of colours, vines, flowers or plain pages, calligraphic letters, light or dark."),
  ],
];

const questions = (t: Say): Array<[question: string, answer: ReactNode]> => [
  [t("Do guests need an account?"), t("No. Each guest gets a link from you, opens the invitation and answers there.")],
  [
    t("Does it work on a phone?"),
    t("Yes. Gather opens in the browser, on a phone, a tablet or a computer, with nothing to install."),
  ],
  [
    t("What happens to what I change in the demo?"),
    t(
      "It stays in the open page and disappears when you reload or close it. The demo's wedding is invented, and every visitor gets a fresh one.",
    ),
  ],
  [
    t("Who sees our data?"),
    <>
      {t(
        "Only the people you invite to your wedding, and whoever runs the app when something needs fixing. Each guest sees just their own invitation.",
      )}{" "}
      <a href="/privacy">{t("Your data and privacy (GDPR)")}</a>
    </>,
  ],
];

/** The two ways on, the same wherever they stand. */
const Ways = ({ t }: { t: Say }) => (
  <p className="home-ways">
    <a className="button button-primary" href="/sign-up">
      {t("Make an account")}
    </a>
    <a className="button button-secondary" href="/demo/dashboard">
      {t("Try the demo")}
    </a>
  </p>
);

export function Home({ lang }: { lang: Lang }) {
  const t = translator(lang);
  return (
    <PageLanguage lang={lang}>
      <div className="home">
        <MenuDecor />
        <SignInDecor />
        <header className="home-top">
          <a className="brand login-brand" href={lang === "ro" ? "/" : "/en"} aria-label="Gather">
            <span className="brand-mark" aria-hidden="true">
              G
            </span>
            <span className="brand-name">
              gather<span>.</span>
            </span>
          </a>
          <nav aria-label={t("Language")} className="lang-switch home-languages">
            {/* A full load, so the page starts over in the other language. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" hrefLang="ro" lang="ro" title="Română" aria-current={lang === "ro" ? "page" : undefined}>
              RO
            </a>
            <a href="/en" hrefLang="en" lang="en" title="English" aria-current={lang === "en" ? "page" : undefined}>
              EN
            </a>
          </nav>
          <a className="button button-secondary" href="/login">
            {t("Sign in")}
          </a>
        </header>

        <main>
          <section className="home-hero">
            <div>
              <h1>{t("Plan your wedding in one place, from the guest list to the last table")}</h1>
              <p className="home-lead">
                {t(
                  "Gather keeps your guests, invitations, tables, vendors and costs together. Your guests answer online, and you always know who is coming, where they sit and what is left to pay.",
                )}
              </p>
              <Ways t={t} />
              <p className="home-note">
                {t("The demo needs no account: it is the whole app, with an invented wedding.")}
              </p>
            </div>
            <PlayingInvitation lang={lang} />
          </section>

          <section className="home-invitations" aria-labelledby="home-invitations">
            <h2 id="home-invitations">{t("An invitation your guests will want to open")}</h2>
            <p>
              {t(
                "Pick a drawing, write your names and a few words, and send each guest their link. They watch the invitation, then say whether they come, with whom and what they eat. Tap one to open it as a guest would; nothing you answer here is sent.",
              )}
            </p>
            <InvitationGallery lang={lang} />
          </section>

          <section className="home-screens" aria-labelledby="home-screens">
            <h2 id="home-screens">{t("Walk through a wedding that is already planned")}</h2>
            <p>
              {t(
                "Ana and Mihai don't exist, but their wedding is almost ready. Open any screen and change what you like.",
              )}
            </p>
            <HomeAppearance lang={lang} />
            <Feature
              page="guests"
              lang={lang}
              title={t("The guest list fills itself in")}
              action={t("Open the guest list")}
              alt={t("The guest list, with each guest's answer, menu and table")}
            >
              <p>
                {t(
                  "Answers arrive in the list as your guests send them: who comes, the menu, the children and the plus-one. Look for a name, filter by answer or side, and see at once who hasn't replied.",
                )}
              </p>
            </Feature>
            <Feature
              page="seating"
              lang={lang}
              title={t("Everyone gets a seat")}
              action={t("Seat a few guests")}
              alt={t("The tables, with who sits at each one and who has no seat yet")}
            >
              <p>
                {t(
                  "Drag a guest onto a table, or tap one and choose. You see how many seats each one has left. On the room plan you place the tables, the dance floor and the bar to scale.",
                )}
              </p>
            </Feature>
            <Feature
              page="expenses"
              lang={lang}
              title={t("The budget follows the guests")}
              action={t("Open the budget")}
              alt={t("The budget, with the total, what was paid and what is left to pay")}
            >
              <p>
                {t(
                  "Menus and drinks are counted for those who said yes, so the total changes with every answer. You see what you paid, what is left and when the next payment is due.",
                )}
              </p>
            </Feature>
            <Feature
              page="dashboard"
              lang={lang}
              title={t("What comes next, at a glance")}
              action={t("Open the dashboard")}
              alt={t("The dashboard, with the next tasks and payments")}
            >
              <p>
                {t(
                  "Tasks and payments stand together, in the order they are due, next to how many guests have answered and how many still need a table.",
                )}
              </p>
            </Feature>
          </section>

          <section className="home-texts home-rest" aria-labelledby="home-rest">
            <h2 id="home-rest">{t("And the rest of the work")}</h2>
            <dl>
              {everythingElse(t).map(([title, text], index) => (
                <div key={title} className="home-box">
                  <dt>
                    {title}
                    <NumberArt kind={index} />
                  </dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="home-texts home-questions" aria-labelledby="home-questions">
            <h2 id="home-questions">{t("Questions")}</h2>
            <dl>
              {questions(t).map(([question, answer], index) => (
                <div key={question} className="home-box">
                  <dt>
                    {question}
                    <NumberArt kind={index} />
                  </dt>
                  <dd>{answer}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="home-start" aria-labelledby="home-start">
            <div className="home-art">
              <EmptyArt />
            </div>
            <h2 id="home-start">{t("Start with the first name on the list")}</h2>
            <p>
              {t(
                "Make an account, name your wedding and add your first guest. You can invite your partner right after.",
              )}
            </p>
            <Ways t={t} />
          </section>
        </main>

        <footer className="home-foot">
          <span className="brand-name">
            gather<span>.</span>
          </span>
          <a href="/demo/dashboard">{t("Demo")}</a>
          <a href="/login">{t("Sign in")}</a>
          <a href="/privacy">{t("Your data and privacy (GDPR)")}</a>
        </footer>
      </div>
    </PageLanguage>
  );
}
