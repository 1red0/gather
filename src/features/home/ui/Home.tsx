import { translator, type Lang } from "@/shared/i18n";

import { HomeAppearance } from "./HomeAppearance";
import { HomeFeatures } from "./HomeFeatures";
import { InvitationGallery, PlayingInvitation } from "./HomeInvitations";
import { HomeTexts } from "./HomeTexts";
import { PageLanguage } from "@/shared/appearance/Language";
import { EmptyArt, MenuDecor, SignInDecor } from "@/shared/appearance/Look";
import { BrandName } from "@/shared/ui/BrandName";

import "./home.css";

/*
 * The public home page, in the language of its address ("/" Romanian, "/en"
 * English). The server writes all of its text. Everything on it is invented,
 * and it says only what the app does (docs/guides/seo.md).
 */

type Say = (text: string) => string;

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
          <a className="brand login-brand" href={lang === "ro" ? "/" : "/en"}>
            <BrandName />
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

          <section className="home-screens" aria-labelledby="home-screens">
            <h2 id="home-screens">{t("Walk through a wedding that is already planned")}</h2>
            <p>
              {t(
                "Ana and Mihai don't exist, but their wedding is almost ready. Open any screen and change what you like.",
              )}
            </p>
            <HomeFeatures lang={lang} />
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

          <HomeTexts lang={lang} />

          <section className="home-invitations" aria-labelledby="home-appearance">
            <h2 id="home-appearance">{t("Make it look like your wedding")}</h2>
            <p>
              {t("Pick what you like: this page and its pictures change at once, and the demo opens the same way.")}
            </p>
            <HomeAppearance lang={lang} />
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
          <span>{t("Made by Andrei")}</span>
          {/* Their address is in the privacy notice, which search engines don't list. */}
          <a href="/privacy">{t("Write to Andrei")}</a>
          <a href="/demo/dashboard">{t("Demo")}</a>
          <a href="/login">{t("Sign in")}</a>
          <a href="/privacy">{t("Your data and privacy (GDPR)")}</a>
        </footer>
      </div>
    </PageLanguage>
  );
}
