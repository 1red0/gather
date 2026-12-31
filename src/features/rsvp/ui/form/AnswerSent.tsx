import { Fragment, type ReactNode } from "react";

import { formatDate } from "@/shared/client/format";
import { CHILD_MENU_TYPES, childMenusFor, type ChildMenu } from "@/shared/domain/enums";
import { PLACE_NAME } from "@/shared/client/event-details";
import { t, tn } from "@/shared/i18n";
import { MenuIcon } from "@/shared/ui/MenuIcon";

import { ceremoniesOf, isForSeveral, namesOn, sentAnswer, type RsvpLink } from "../../model/rsvp-link";
import { DateChanged } from "./DateChanged";
import { type Phase, phaseOf } from "../../model/wedding-day";
import { Places } from "./Places";
import { Questions } from "./Questions";
import { dearGuests, onlyAnswer, placeAnswer, weddingDay } from "./words";

const CHILD_MENU_LABEL: Record<ChildMenu, string> = {
  child: "children's standard menu",
  vegetarian: "children's vegetarian menu",
};

/** "3 children: 2 × children's standard menu, 1 × children's vegetarian menu", with the menus where they are served. */
function Children({ link, withMenus }: { link: RsvpLink; withMenus: boolean }) {
  const count = link.children_count ?? 0;
  if (!count) return t("No children");
  const total = tn(count, "{n} child", "{n} children");
  if (!withMenus) return total;
  const menus = childMenusFor(count, link.children_menus);
  const counted = CHILD_MENU_TYPES.map((menu) => ({ menu, times: menus.filter((one) => one === menu).length }));
  return (
    <>
      {total}:{" "}
      {counted
        .filter(({ times }) => times > 0)
        .map(({ menu, times }, index) => (
          <Fragment key={menu}>
            {index > 0 && ", "}
            <MenuIcon kind={menu} />
            {count > 1 && `${times} × `}
            {t(CHILD_MENU_LABEL[menu])}
          </Fragment>
        ))}
    </>
  );
}

/** Whether they come, at each place when there are ceremonies. */
function WhereTheyCome({ link, title }: { link: RsvpLink; title: string }) {
  const { comesTo, toParty, anywhere } = sentAnswer(link);
  const ceremonies = ceremoniesOf(link);
  const several = isForSeveral(link);
  if (ceremonies.length === 0 || !anywhere)
    return (
      <p className="rsvp-answer-title">
        {title}: <strong>{onlyAnswer(toParty, several)}</strong>
      </p>
    );
  return (
    <>
      <p className="rsvp-answer-title">{title}:</p>
      <ul className="rsvp-answer-places">
        {(link.places ?? []).map(({ kind }) => (
          <li key={kind} className={comesTo(kind) ? undefined : "is-declined"}>
            {t(PLACE_NAME[kind])}: <strong>{placeAnswer(comesTo(kind), several)}</strong>
          </li>
        ))}
      </ul>
    </>
  );
}

/** The answer the couple has: where they come, and who. */
export function GivenAnswer({ link, title }: { link: RsvpLink; title: string }) {
  return (
    <div className="rsvp-answer">
      <WhereTheyCome link={link} title={title} />
      {sentAnswer(link).anywhere && <WhoComes link={link} />}
    </div>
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
                {guest.diet && ` · ${guest.diet}`}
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

/** What the card says first: to who comes and who doesn't, before the wedding, on the day and after it. */
function headline(link: RsvpLink, phase: Phase): { title: string; text: string } {
  const { anywhere } = sentAnswer(link);
  if (phase === "after")
    return {
      title: dearGuests(link),
      text: anywhere
        ? t("Thank you for being there with us.")
        : t("The wedding took place on {date}. We missed you.", { date: weddingDay(link) }),
    };
  if (phase === "today" && anywhere)
    return { title: t("See you today, {names}!", { names: namesOn(link) }), text: t("Here is where we meet.") };
  if (link.answered_by_couple)
    return {
      title: dearGuests(link),
      text: anywhere ? t("We noted that you are coming.") : t("We noted that you can't come."),
    };
  return {
    title: t("Thank you, {names}!", { names: namesOn(link) }),
    text: anywhere ? t("We can't wait to celebrate with you.") : t("We'll miss you. Thank you for letting us know."),
  };
}

/** The answer, the message left with it, the places and whether it can be changed; on the day the places come first. */
function Details({ link, phase, onChange }: { link: RsvpLink; phase: Phase; onChange: () => void }) {
  // Whoever doesn't come has no use for a map.
  const { anywhere, comesTo } = sentAnswer(link);
  if (phase === "after") return anywhere && <Places link={link} />;
  const places = anywhere && <Places link={link} comesTo={comesTo} />;
  return (
    <>
      {phase === "today" && places}
      <GivenAnswer link={link} title={t("Your answer")} />
      {link.message && (
        <div className="rsvp-message-sent">
          <p className="rsvp-answer-title">{t("Your message")}:</p>
          <blockquote>{link.message}</blockquote>
        </div>
      )}
      {phase !== "today" && places}
      <Questions link={link} />
      <ChangeAnswer link={link} onChange={onChange} />
    </>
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
  const phase = phaseOf(link);
  const isThanks = sentAnswer(link).anywhere && phase !== "after";
  const { title, text } = headline(link, phase);
  return (
    <div className="rsvp-card rsvp-done">
      {switches}
      <span className={`rsvp-check${isThanks ? "" : " is-heart"}`} aria-hidden="true">
        {/* The second sign asks for a letter-like heart, not the red emoji. */}
        {isThanks ? "✓" : "\u2665\uFE0E"}
      </span>
      {link.couple && <p className="rsvp-couple">{t("The wedding of {names}", { names: link.couple })}</p>}
      <h1 tabIndex={-1}>{title}</h1>
      <p className="page-description">{text}</p>
      <DateChanged link={link} />
      <Details link={link} phase={phase} onChange={onChange} />
    </div>
  );
}
