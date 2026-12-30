import type { ReactNode } from "react";

import { NumberArt } from "@/shared/appearance/Look";
import { translator, type Lang } from "@/shared/i18n";

type Say = (text: string) => string;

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
  [t("What does it cost?"), t("Nothing. Gather is free.")],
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

/** Short texts side by side, each under a name of its own. */
const Boxes = ({ texts }: { texts: Array<[name: string, text: ReactNode]> }) => (
  <dl>
    {texts.map(([name, text], index) => (
      <div key={name} className="home-box">
        <dt>
          {name}
          <NumberArt kind={index} />
        </dt>
        <dd>{text}</dd>
      </div>
    ))}
  </dl>
);

/** What else the app does, and what people ask about it. */
export function HomeTexts({ lang }: { lang: Lang }) {
  const t = translator(lang);
  return (
    <>
      <section className="home-texts home-rest" aria-labelledby="home-rest">
        <h2 id="home-rest">{t("And the rest of the work")}</h2>
        <Boxes texts={everythingElse(t)} />
      </section>

      <section className="home-texts home-questions" aria-labelledby="home-questions">
        <h2 id="home-questions">{t("Questions")}</h2>
        <Boxes texts={questions(t)} />
      </section>
    </>
  );
}
