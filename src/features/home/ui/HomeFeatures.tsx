import type { ReactNode } from "react";

import { translator, type Lang } from "@/shared/i18n";

import { Screen, type Shown } from "./HomeAppearance";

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

/** The app's main screens, each with what it is for and a way into the demo. */
export function HomeFeatures({ lang }: { lang: Lang }) {
  const t = translator(lang);
  return (
    <>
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
    </>
  );
}
