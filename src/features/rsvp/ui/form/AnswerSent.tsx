import type { ReactNode } from "react";

import { formatDate } from "@/shared/client/format";
import { childMenusFor, type ChildMenu } from "@/shared/domain/enums";
import { PLACE_NAME } from "@/shared/client/event-details";
import { t, tn } from "@/shared/i18n";
import { MenuIcon } from "@/shared/ui/MenuIcon";

import { ceremoniesOf, isForSeveral, namesOn, sentAnswer, type RsvpLink } from "../../model/rsvp-link";
import { Places } from "./Places";
import { onlyAnswer, placeAnswer } from "./words";

const CHILD_MENU_LABEL: Record<ChildMenu, string> = {
  child: "children's standard menu",
  vegetarian: "children's vegetarian menu",
};

/** "2 children: children's menu, vegetarian menu", each menu with its icon where one is served. */
function Children({ link, withMenus }: { link: RsvpLink; withMenus: boolean }) {
  const count = link.children_count ?? 0;
  if (!count) return t("No children");
  const total = tn(count, "{n} child", "{n} children");
  if (!withMenus) return total;
  return (
    <>
      {total}:{" "}
      {childMenusFor(count, link.children_menus).map((menu, index) => (
        <span key={index} className="menu-with-icon">
          <MenuIcon kind={menu} />
          {t(CHILD_MENU_LABEL[menu])}
          {index < count - 1 ? ", " : ""}
        </span>
      ))}
    </>
  );
}

/** Whether they come, at each place when there are ceremonies. */
function WhereTheyCome({ link }: { link: RsvpLink }) {
  const { comesTo, toParty } = sentAnswer(link);
  const ceremonies = ceremoniesOf(link);
  const several = isForSeveral(link);
  if (ceremonies.length === 0)
    return (
      <p className="rsvp-answer-title">
        {t("Your answer")}: <strong>{onlyAnswer(toParty, several)}</strong>
      </p>
    );
  return (
    <>
      <p className="rsvp-answer-title">{t("Your answer")}:</p>
      <ul className="rsvp-answer-places">
        {[...ceremonies, "restaurant" as const].map((kind) => (
          <li key={kind} className={comesTo(kind) ? undefined : "is-declined"}>
            {t(PLACE_NAME[kind])}: <strong>{placeAnswer(comesTo(kind), several)}</strong>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Who comes, with their menus: those only matter at the party, at the ceremonies only who comes. */
function WhoComes({ link }: { link: RsvpLink }) {
  const { toParty, people, declined } = sentAnswer(link);
  const named = toParty || !!link.plus_one || declined.length > 0;
  return (
    <ul>
      {named &&
        people.map((guest) => (
          <li key={guest.id}>
            {guest.name}
            {toParty && (
              <>
                {" "}
                · <MenuIcon kind={guest.menu_type} />
                {guest.menu_type === "vegetarian" ? t("Vegetarian menu") : t("Standard menu")}
              </>
            )}
          </li>
        ))}
      {declined.map((guest) => (
        <li key={guest.id} className="is-declined">
          {guest.name} · {t("Can't make it")}
        </li>
      ))}
      <li>
        <Children link={link} withMenus={toParty} />
      </li>
    </ul>
  );
}

/** Whether, and until when, the answer can still be changed. */
function ChangeAnswer({ link, onChange }: { link: RsvpLink; onChange: () => void }) {
  if (!link.can_change)
    return (
      <p className="inline-notice rsvp-locked">
        {t(
          "You have already answered. Answers can no longer be changed here in the last 30 days before the wedding; if something has changed, please let the couple know.",
        )}
      </p>
    );
  return (
    <div className="rsvp-change">
      <button className="button button-secondary" type="button" onClick={onChange}>
        {t("Change my answer")}
      </button>
      {link.change_deadline && (
        <small>{t("You can change it until {date}.", { date: formatDate(link.change_deadline) })}</small>
      )}
    </div>
  );
}

/** Guests who already answered see their answer first, and change it on request. */
export function AnswerSent({
  link,
  switches,
  onChange,
}: {
  link: RsvpLink;
  switches: ReactNode;
  onChange: () => void;
}) {
  const { anywhere } = sentAnswer(link);
  return (
    <div className="rsvp-card rsvp-done">
      {switches}
      <span className={`rsvp-check${anywhere ? "" : " is-declined"}`} aria-hidden="true">
        {anywhere ? "✓" : "✕"}
      </span>
      <h1>{t("Thank you, {names}!", { names: namesOn(link) })}</h1>
      <p className="page-description">
        {anywhere ? t("We can't wait to celebrate with you.") : t("We'll miss you. Thank you for letting us know.")}
      </p>
      <div className="rsvp-answer">
        <WhereTheyCome link={link} />
        {anywhere && <WhoComes link={link} />}
      </div>
      {link.message && (
        <div className="rsvp-message-sent">
          <p className="rsvp-answer-title">{t("Your message")}:</p>
          <blockquote>{link.message}</blockquote>
        </div>
      )}
      <Places link={link} />
      <ChangeAnswer link={link} onChange={onChange} />
    </div>
  );
}
