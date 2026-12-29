"use client";

import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import { formatDate } from "@/shared/client/format";
import { showPalette } from "@/shared/appearance/theme";
import { MAX_CHILDREN, tooManyChildren, type Palette } from "@/shared/domain/enums";
import { t, tn, tServer } from "@/shared/i18n";
import { errorText } from "@/shared/client/error-text";

import {
  EventInfo,
  InvitationPlaces,
  hasEventDetails,
  type EventDetails,
  type InvitationPlace,
} from "@/shared/ui/EventInfo";
import type { InvitationCard } from "./Invitation";
import { ChildrenPicker, resizeMenus, type ChildMenu } from "@/features/guests/ui/ChildrenPicker";
import { MenuChoice, MenuIcon } from "@/shared/ui/MenuIcon";
import { QuickSwitches } from "@/shared/appearance/QuickSwitches";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";

/** Loaded only for a wedding that has an invitation; white like its paper meanwhile. */
const Invitation = dynamic(() => import("./Invitation").then((module) => module.Invitation), { ssr: false });
const FormMotif = dynamic(() => import("./InvitationArt").then((module) => module.FormMotif), { ssr: false });

interface InvitedGuest {
  id: number;
  name: string;
  menu_type: "standard" | "vegetarian";
  rsvp_status: "yes" | "no" | "pending";
  always_attending: boolean;
  /** They come to the party or a ceremony (true on an invitation not answered yet). */
  coming?: boolean;
}

/** The guest comes somewhere: to the party, or only to a ceremony (then their rsvp_status is "no"). */
const isComing = (guest: InvitedGuest) => guest.coming ?? guest.rsvp_status !== "no";

/** What a link answers with. */
export interface Invitation {
  guests: InvitedGuest[];
  responded_at: number | null;
  answered: boolean;
  change_deadline: string | null;
  can_change: boolean;
  /** The wedding's colours. */
  palette: Palette;
  /** What the link opens with before the form, when the couple picked something. */
  card?: InvitationCard | null;
  event?: EventDetails;
  /** The ceremonies this invitation's guests attend, then the party. */
  places?: InvitationPlace[];
  /** Their answer for each ceremony on the invitation. */
  ceremony_answers?: Partial<Record<Ceremony, Answer | null>>;
  /** Children coming: what the couple entered, or the guests' own answer. */
  children_count?: number;
  /** Each child's menu, one per child. */
  children_menus?: ChildMenu[];
  /** Whether whoever comes alone may bring a plus-one, named here. */
  plus_one_allowed?: boolean;
  /** The plus-one named on this link, and the invited guest who brings them. */
  plus_one?: { id: number; name: string; menu_type: "standard" | "vegetarian"; with_guest_id?: number | null } | null;
  /** The message they left the couple. */
  message?: string | null;
}

/** Longest message a guest can leave (the server's MAX_RSVP_MESSAGE_LENGTH). */
const MESSAGE_MAX = 1000;

const CHILD_MENU_LABEL: Record<ChildMenu, string> = {
  child: "children's standard menu",
  vegetarian: "children's vegetarian menu",
};

type MenuType = "standard" | "vegetarian";
/** The two menus a guest chooses from. */
const guestMenuOptions = (): Array<[MenuType, string]> => [
  ["standard", t("Standard")],
  ["vegetarian", t("Vegetarian")],
];

/** "2 children: children's menu, vegetarian menu", each menu with its icon. */
function childrenSummary(invitation: Invitation) {
  const count = invitation.children_count ?? 0;
  const menus = resizeMenus(invitation.children_menus ?? [], count);
  return (
    <>
      {tn(count, "{n} child", "{n} children")}:{" "}
      {menus.map((menu, index) => (
        <span key={index} className="menu-with-icon">
          <MenuIcon kind={menu} />
          {t(CHILD_MENU_LABEL[menu])}
          {index < menus.length - 1 ? ", " : ""}
        </span>
      ))}
    </>
  );
}

/** At least a first and a last name. */
const FULL_NAME = /^\S+(\s+\S+)+$/;

type Answer = "yes" | "no";
type Ceremony = "church" | "city_hall";

/** Where each answer is asked: the ceremonies on the invitation, then the party. */
const PLACE_QUESTION: Record<InvitationPlace["kind"], string> = {
  city_hall: "Civil ceremony",
  church: "Religious ceremony",
  restaurant: "Party",
};

/** The ceremonies on the invitation, in the order of the day. */
const ceremoniesOf = (invitation: Invitation): Ceremony[] =>
  (invitation.places ?? []).map((place) => place.kind).filter((kind): kind is Ceremony => kind !== "restaurant");

async function request(token: string, body?: unknown): Promise<Invitation> {
  const response = await fetch(`/api/rsvp/${encodeURIComponent(token)}`, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.detail ?? "");
  return data as Invitation;
}

/** Where and when: City Hall and church for the guests invited there, then the party. */
function Places({ invitation }: { invitation: Invitation }) {
  if (invitation.places) return <InvitationPlaces places={invitation.places} />;
  return hasEventDetails(invitation.event) ? <EventInfo event={invitation.event} /> : null;
}

/** Today's date (YYYY-MM-DD) on the guest's device. */
function localToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** "We'll be there" / "I can't make it" for one place. */
function yesNoLabel(yes: boolean, several: boolean): string {
  if (several) return yes ? t("We'll be there") : t("We can't make it");
  return yes ? t("I'll be there") : t("I can't make it");
}

/**
 * The invited guests who come: everyone when someone always attends, the one
 * guest of a single invitation when they come anywhere, otherwise those ticked.
 */
function comingIds(invitation: Invitation, anywhere: boolean, ticked: number[]): number[] {
  const ids = invitation.guests.map((guest) => guest.id);
  if (invitation.guests.some((guest) => guest.always_attending)) return ids;
  if (!anywhere) return [];
  return ids.length === 1 ? ids : ids.filter((id) => ticked.includes(id));
}

/** Sending an answer in a preview: only shown, never sent. */
const answered = (
  invitation: Invitation,
  answer: Answer,
  who: number[],
  menus: Record<number, string>,
  body: Record<string, unknown>,
): Invitation => ({
  ...invitation,
  answered: true,
  guests: invitation.guests.map((guest) => ({
    ...guest,
    rsvp_status: who.includes(guest.id) ? answer : "no",
    menu_type: menus[guest.id] === "vegetarian" ? "vegetarian" : "standard",
  })),
  children_menus: body.children_menus as ChildMenu[],
  children_count: (body.children_menus as ChildMenu[]).length,
  plus_one: body.plus_one ? { id: 0, ...(body.plus_one as { name: string; menu_type: MenuType }) } : null,
  message: body.message as string | null,
});

/**
 * The page a guest opens from their private link to answer the invitation.
 * With `sample` (the preview in Settings) it shows that instead of a link's
 * invitation and sends nothing; `atForm` starts it at the form.
 */
export function RsvpForm({ sample, atForm = false }: { sample?: Invitation; atForm?: boolean }) {
  const token = String(useParams<{ token: string }>().token ?? "");
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<Answer | "">("");
  const [ceremonyAnswers, setCeremonyAnswers] = useState<Partial<Record<Ceremony, Answer>>>({});
  const [menus, setMenus] = useState<Record<number, string>>({});
  const [saving, setSaving] = useState(false);
  const [bringsChildren, setBringsChildren] = useState<Answer | "">("");
  const [childMenus, setChildMenus] = useState<ChildMenu[]>([]);
  const [bringsPlusOne, setBringsPlusOne] = useState<Answer | "">("");
  const [plusOneName, setPlusOneName] = useState("");
  const [plusOneMenu, setPlusOneMenu] = useState<MenuType>("standard");
  const [message, setMessage] = useState("");
  // The invited guests who come (each answers for themselves); the others said no.
  const [coming, setComing] = useState<number[]>([]);
  // Guests who already answered see their answer first, and edit on request.
  const [editing, setEditing] = useState(false);
  // The couple's invitation comes before the form, until the guest goes on to answer.
  const [atInvitation, setAtInvitation] = useState(false);
  const page = useRef<HTMLDivElement>(null);

  useEffect(() => {
    (sample ? Promise.resolve(sample) : request(token))
      .then((loaded) => {
        if (!sample) showPalette(loaded.palette);
        setInvitation(loaded);
        // The party answer is "yes" when anyone on the invitation comes.
        if (loaded.answered) setStatus(loaded.guests.some((guest) => guest.rsvp_status === "yes") ? "yes" : "no");
        setCeremonyAnswers(
          loaded.answered
            ? Object.fromEntries(Object.entries(loaded.ceremony_answers ?? {}).filter(([, answer]) => answer))
            : {},
        );
        // Who comes: everyone on a new invitation (they untick whoever can't), else everyone who comes somewhere.
        const everyone = loaded.guests.map((guest) => guest.id);
        const stillComing = loaded.guests.filter(isComing).map((guest) => guest.id);
        setComing(loaded.answered && stillComing.length > 0 ? stillComing : everyone);
        setMenus(Object.fromEntries(loaded.guests.map((guest) => [guest.id, guest.menu_type])));
        // The count the couple entered (or the guest's last answer) is filled in; the guest can change it.
        if (loaded.children_count) {
          setBringsChildren("yes");
          setChildMenus(resizeMenus(loaded.children_menus ?? [], loaded.children_count));
        } else if (loaded.answered) {
          setBringsChildren("no");
        }
        if (loaded.plus_one) {
          setBringsPlusOne("yes");
          setPlusOneName(loaded.plus_one.name);
          setPlusOneMenu(loaded.plus_one.menu_type);
        } else if (loaded.answered && loaded.plus_one_allowed) {
          setBringsPlusOne("no");
        }
        setMessage(loaded.message ?? "");
        // Past the deadline the link only shows the answer; nothing to fill in.
        setEditing(!loaded.answered && loaded.can_change);
        setAtInvitation(!!loaded.card && !loaded.answered && loaded.can_change && !atForm);
      })
      .catch((loadError) => setError(errorText(loadError, t("Something went wrong. Please try again."))));
  }, [token, sample, atForm]);

  /** "Yes" starts at one child (or what was there); "No" brings none. */
  function chooseChildren(answer: Answer) {
    setBringsChildren(answer);
    if (answer === "yes" && childMenus.length === 0) setChildMenus(["child"]);
  }

  /** From the invitation to the form: from its top, with the keyboard there too. */
  function goToForm() {
    setAtInvitation(false);
    requestAnimationFrame(() => {
      if (!sample) window.scrollTo({ top: 0 });
      page.current?.focus({ preventScroll: true });
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    // The couple and godparents always attend; they only choose menus.
    const always = invitation?.guests.some((guest) => guest.always_attending);
    let answer = always ? "yes" : status;
    if (!answer || !invitation) return;
    let ceremonies = Object.fromEntries(
      ceremoniesOf(invitation).map((kind) => [kind, always ? "yes" : ceremonyAnswers[kind]]),
    );
    // Coming anywhere (the party or a ceremony): a plus-one and children come along to every place they said yes to.
    const anywhere = answer === "yes" || Object.values(ceremonies).includes("yes");
    const who = comingIds(invitation, anywhere, coming);
    if (who.length === 0) {
      // Nobody comes: a plain no, everywhere.
      answer = "no";
      ceremonies = Object.fromEntries(Object.keys(ceremonies).map((kind) => [kind, "no"]));
    }
    const ownMenus = Object.fromEntries(Object.entries(menus).filter(([id]) => who.includes(Number(id))));
    const body: Record<string, unknown> = {
      status: answer,
      coming: who,
      menus: ownMenus,
      ceremonies,
      message: message.trim() || null,
    };
    body.children_menus = who.length > 0 && bringsChildren === "yes" ? childMenus : [];
    if ((body.children_menus as ChildMenu[]).length > MAX_CHILDREN) {
      // The numbers entered for each of the two, added up: they lower them, nobody is dropped for them.
      setError(tServer(tooManyChildren(childMenus.length)));
      return;
    }
    if (invitation.plus_one_allowed) {
      // Only someone who comes alone brings a plus-one; with two coming there is none.
      body.plus_one =
        who.length === 1 && bringsPlusOne === "yes"
          ? { name: plusOneName.trim().replace(/\s+/g, " "), menu_type: plusOneMenu }
          : null;
    }
    setSaving(true);
    setError(null);
    try {
      setInvitation(sample ? answered(invitation, answer, who, menus, body) : await request(token, body));
      setStatus(answer);
      setEditing(false);
      // The thank-you card is short: show it from the top, not half scrolled.
      if (sample) page.current?.scrollIntoView({ behavior: "smooth" });
      else window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (saveError) {
      setError(errorText(saveError, t("Something went wrong. Please try again.")));
    } finally {
      setSaving(false);
    }
  }

  if (!invitation) {
    return (
      <div className="rsvp-card">
        <QuickSwitches className="card-switches" />
        <p className="eyebrow">{t("YOU'RE INVITED")}</p>
        {error ? (
          <p className="form-error">{error}</p>
        ) : (
          <p className="page-description">{t("Opening your invitation…")}</p>
        )}
      </div>
    );
  }

  // Full names: the list may hold "Surname Given" or "Given Surname".
  const names = invitation.guests.map((guest) => guest.name).join(" & ");
  const fixed = invitation.guests.some((guest) => guest.always_attending);
  // The answer deadline (30 days before the wedding), while it is still ahead.
  const respondBy =
    invitation.change_deadline && localToday() <= invitation.change_deadline ? invitation.change_deadline : null;

  if (atInvitation && invitation.card) {
    return (
      <div className="inv-screen">
        <Invitation
          card={{
            ...invitation.card,
            guests: invitation.guests.map((guest) => guest.name),
            date: invitation.event?.event_date ?? null,
          }}
          onAnswer={goToForm}
        />
      </div>
    );
  }

  const switches = !sample && <QuickSwitches className="card-switches" />;
  /** After an invitation the card carries something of its drawing on its top edge. */
  const framed = (content: ReactNode, again = false) =>
    invitation.card ? (
      <div ref={page} className="rsvp-after-invitation" tabIndex={-1}>
        <FormMotif design={invitation.card.design} />
        {content}
        {again && (
          <button className="button button-quiet" type="button" onClick={() => setAtInvitation(true)}>
            {t("See the invitation again")}
          </button>
        )}
      </div>
    ) : (
      content
    );

  if (!invitation.answered && !invitation.can_change) {
    // The respond-by date has passed without an answer: the couple takes it from here.
    return framed(
      <div className="rsvp-card">
        {switches}
        <p className="eyebrow">{t("YOU'RE INVITED")}</p>
        <h1>{invitation.guests.length > 1 ? t("Dear {names}", { names }) : t("Dear {name}", { name: names })}</h1>
        <p className="inline-notice rsvp-locked">
          {invitation.change_deadline
            ? t("The last day to answer here was {date}. Please let the couple know whether you can come.", {
                date: formatDate(invitation.change_deadline),
              })
            : t("The date to answer here has passed. Please let the couple know whether you can come.")}
        </p>
        <Places invitation={invitation} />
      </div>,
    );
  }

  if (!editing) {
    // Their answer as stored: coming (with menus) or not, per place when there are ceremonies.
    const party = invitation.guests.some((guest) => guest.rsvp_status !== "no");
    const kinds = ceremoniesOf(invitation);
    const coming = party || kinds.some((kind) => invitation.ceremony_answers?.[kind] === "yes");
    // Whoever comes (to the party, or only to a ceremony), then the plus-one; whoever comes nowhere is named apart.
    const attending = invitation.guests.filter((guest) => (party ? guest.rsvp_status !== "no" : isComing(guest)));
    const declined = invitation.guests.filter((guest) => !isComing(guest));
    const people = [...attending, ...(invitation.plus_one ? [invitation.plus_one] : [])];
    return framed(
      <div className="rsvp-card rsvp-done">
        {switches}
        <span className={`rsvp-check${coming ? "" : " is-declined"}`} aria-hidden="true">
          {coming ? "✓" : "✕"}
        </span>
        <h1>{t("Thank you, {names}!", { names })}</h1>
        <p className="page-description">
          {coming ? t("We can't wait to celebrate with you.") : t("We'll miss you. Thank you for letting us know.")}
        </p>
        <div className="rsvp-answer">
          {kinds.length === 0 ? (
            <p className="rsvp-answer-title">
              {t("Your answer")}:{" "}
              <strong>
                {invitation.guests.length > 1
                  ? coming
                    ? t("Yes, we'll be there")
                    : t("Sorry, we can't make it")
                  : coming
                    ? t("Yes, I'll be there")
                    : t("Sorry, I can't make it")}
              </strong>
            </p>
          ) : (
            <>
              <p className="rsvp-answer-title">{t("Your answer")}:</p>
              <ul className="rsvp-answer-places">
                {[...kinds, "restaurant" as const].map((kind) => {
                  const yes = kind === "restaurant" ? party : invitation.ceremony_answers?.[kind] === "yes";
                  return (
                    <li key={kind} className={yes ? undefined : "is-declined"}>
                      {t(PLACE_QUESTION[kind])}: <strong>{yesNoLabel(yes, invitation.guests.length > 1)}</strong>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {coming && (
            <ul>
              {/* Menus only matter at the party; at the ceremonies only who comes. */}
              {(party || invitation.plus_one || declined.length ? people : []).map((guest) => (
                <li key={guest.id}>
                  {party ? (
                    <>
                      {guest.name} · <MenuIcon kind={guest.menu_type === "vegetarian" ? "vegetarian" : "standard"} />
                      {guest.menu_type === "vegetarian" ? t("Vegetarian menu") : t("Standard menu")}
                    </>
                  ) : (
                    guest.name
                  )}
                </li>
              ))}
              {declined.map((guest) => (
                <li key={guest.id} className="is-declined">
                  {guest.name} · {t("Can't make it")}
                </li>
              ))}
              <li>
                {invitation.children_count
                  ? party
                    ? childrenSummary(invitation)
                    : tn(invitation.children_count, "{n} child", "{n} children")
                  : t("No children")}
              </li>
            </ul>
          )}
        </div>
        {invitation.message && (
          <div className="rsvp-message-sent">
            <p className="rsvp-answer-title">{t("Your message")}:</p>
            <blockquote>{invitation.message}</blockquote>
          </div>
        )}
        <Places invitation={invitation} />
        {invitation.can_change ? (
          <div className="rsvp-change">
            <button className="button button-secondary" type="button" onClick={() => setEditing(true)}>
              {t("Change my answer")}
            </button>
            {invitation.change_deadline && (
              <small>{t("You can change it until {date}.", { date: formatDate(invitation.change_deadline) })}</small>
            )}
          </div>
        ) : (
          <p className="inline-notice rsvp-locked">
            {t(
              "You have already answered. Answers can no longer be changed here in the last 30 days before the wedding; if something has changed, please let the couple know.",
            )}
          </p>
        )}
      </div>,
    );
  }

  // Coming to at least one place: then they may bring a plus-one and children, who come along everywhere they said yes.
  const comingAnywhere =
    fixed || status === "yes" || ceremoniesOf(invitation).some((kind) => ceremonyAnswers[kind] === "yes");
  const atParty = fixed || status === "yes";
  // Two people on the invitation: each answers for themselves, and whoever comes alone may bring someone else.
  const several = invitation.guests.length > 1;
  const askWho = several && !fixed && comingAnywhere;
  const who = comingIds(invitation, comingAnywhere, coming);
  const offerPlusOne = comingAnywhere && !!invitation.plus_one_allowed && who.length === 1;
  const alone = several && who.length === 1 ? invitation.guests.find((guest) => guest.id === who[0]) : undefined;
  const toggleComing = (id: number) =>
    setComing((current) => (current.includes(id) ? current.filter((other) => other !== id) : [...current, id]));

  const form = (
    <form className="rsvp-card" onSubmit={submit}>
      {switches}
      <p className="eyebrow">{t("YOU'RE INVITED")}</p>
      {/* No comma after the names; one guest gets the singular greeting ("Dragă"). */}
      <h1>{invitation.guests.length > 1 ? t("Dear {names}", { names }) : t("Dear {name}", { name: names })}</h1>
      <p className="page-description">
        {invitation.answered
          ? t("You have already answered; you can change it here.")
          : t("Will you celebrate with us?")}
      </p>
      {respondBy && (
        <p className="rsvp-deadline">{t("You can respond until {date}.", { date: formatDate(respondBy) })}</p>
      )}
      <Places invitation={invitation} />

      {!fixed && ceremoniesOf(invitation).length > 0 && (
        <div className="rsvp-places-choice">
          {[...ceremoniesOf(invitation), "restaurant" as const].map((kind) => {
            const value = kind === "restaurant" ? status : (ceremonyAnswers[kind] ?? "");
            const set = (answer: Answer) =>
              kind === "restaurant"
                ? setStatus(answer)
                : setCeremonyAnswers((current) => ({ ...current, [kind]: answer }));
            return (
              <fieldset key={kind} className="rsvp-choice is-compact">
                <legend>{t(PLACE_QUESTION[kind])}</legend>
                {(["yes", "no"] as const).map((answer) => (
                  <label key={answer} className={value === answer ? "is-checked" : undefined}>
                    <input
                      type="radio"
                      name={`answer-${kind}`}
                      value={answer}
                      checked={value === answer}
                      onChange={() => set(answer)}
                      required
                    />
                    <span>{yesNoLabel(answer === "yes", invitation.guests.length > 1)}</span>
                  </label>
                ))}
              </fieldset>
            );
          })}
        </div>
      )}

      {!fixed && ceremoniesOf(invitation).length === 0 && (
        <fieldset className="rsvp-choice">
          <legend className="visually-hidden">{t("Your answer")}</legend>
          <label className={status === "yes" ? "is-checked" : undefined}>
            <input
              type="radio"
              name="status"
              value="yes"
              checked={status === "yes"}
              onChange={() => setStatus("yes")}
              required
            />
            <span>{invitation.guests.length > 1 ? t("Yes, we'll be there") : t("Yes, I'll be there")}</span>
          </label>
          <label className={status === "no" ? "is-checked" : undefined}>
            <input type="radio" name="status" value="no" checked={status === "no"} onChange={() => setStatus("no")} />
            <span>{invitation.guests.length > 1 ? t("Sorry, we can't make it") : t("Sorry, I can't make it")}</span>
          </label>
        </fieldset>
      )}

      {askWho && (
        <fieldset className="rsvp-who">
          <legend>{t("Who is coming?")}</legend>
          <p className="field-hint">{t("Untick whoever can't make it.")}</p>
          <div className="rsvp-choice">
            {invitation.guests.map((guest) => (
              <label key={guest.id} className={coming.includes(guest.id) ? "is-checked" : undefined}>
                <input
                  type="checkbox"
                  name={`coming_${guest.id}`}
                  checked={coming.includes(guest.id)}
                  onChange={() => toggleComing(guest.id)}
                />
                <span>{guest.name}</span>
              </label>
            ))}
          </div>
          {who.length === 0 && (
            <p className="field-hint" role="status">
              {t("Tick at least one of you, or answer above that you can't make it.")}
            </p>
          )}
        </fieldset>
      )}

      {atParty && who.length > 0 && (
        <fieldset className="rsvp-menus">
          <legend>{t("Menu")}</legend>
          {invitation.guests
            .filter((guest) => who.includes(guest.id))
            .map((guest) => (
              <div key={guest.id} className="form-field">
                <span>{guest.name}</span>
                <MenuChoice
                  name={`menu_${guest.id}`}
                  label={guest.name}
                  value={(menus[guest.id] ?? "standard") as MenuType}
                  options={guestMenuOptions()}
                  onChange={(menu) => setMenus((current) => ({ ...current, [guest.id]: menu }))}
                />
              </div>
            ))}
        </fieldset>
      )}

      {offerPlusOne && (
        <fieldset className="rsvp-plus-one">
          <legend>
            {alone ? t("Is {name} bringing someone else?", { name: alone.name }) : t("Are you bringing a plus-one?")}
          </legend>
          <div className="rsvp-choice is-compact">
            {(["yes", "no"] as const).map((answer) => (
              <label key={answer} className={bringsPlusOne === answer ? "is-checked" : undefined}>
                <input
                  type="radio"
                  name="plus_one"
                  value={answer}
                  checked={bringsPlusOne === answer}
                  onChange={() => setBringsPlusOne(answer)}
                  required
                />
                <span>
                  {alone
                    ? answer === "yes"
                      ? t("Yes, with someone else")
                      : t("No, without a plus-one")
                    : answer === "yes"
                      ? t("Yes, I'm bringing someone")
                      : t("No, I'm coming alone")}
                </span>
              </label>
            ))}
          </div>
          {bringsPlusOne === "yes" && (
            <>
              <label className="form-field">
                <span>{t("Their full name (first and last name)")}</span>
                <input
                  type="text"
                  name="plus_one_name"
                  autoComplete="off"
                  maxLength={120}
                  required
                  value={plusOneName}
                  onChange={(event) => setPlusOneName(event.target.value)}
                />
                {plusOneName.trim() && !FULL_NAME.test(plusOneName.trim()) && (
                  <small className="field-hint">
                    {t("Please write the plus-one's full name (first and last name)")}
                  </small>
                )}
              </label>
              {atParty && (
                <div className="form-field">
                  <span>{t("Their menu")}</span>
                  <MenuChoice
                    name="plus_one_menu"
                    label={t("Their menu")}
                    value={plusOneMenu}
                    options={guestMenuOptions()}
                    onChange={setPlusOneMenu}
                  />
                </div>
              )}
            </>
          )}
        </fieldset>
      )}

      {comingAnywhere && who.length > 0 && (
        <fieldset className="rsvp-children">
          <legend>{t("Are you bringing children?")}</legend>
          <div className="rsvp-choice is-compact">
            {(["yes", "no"] as const).map((answer) => (
              <label key={answer} className={bringsChildren === answer ? "is-checked" : undefined}>
                <input
                  type="radio"
                  name="children"
                  value={answer}
                  checked={bringsChildren === answer}
                  onChange={() => chooseChildren(answer)}
                  required
                />
                <span>{answer === "yes" ? t("Yes") : t("No")}</span>
              </label>
            ))}
          </div>
          {bringsChildren === "yes" && (
            <ChildrenPicker
              menus={childMenus}
              onChange={setChildMenus}
              min={1}
              label={t("How many children?")}
              idPrefix="rsvp-children"
              withMenus={atParty}
            />
          )}
        </fieldset>
      )}

      {who.length > 0 && ceremoniesOf(invitation).length > 0 && (offerPlusOne || bringsChildren === "yes") && (
        <p className="field-hint rsvp-follow-hint">{t("Whoever comes with you joins you everywhere you said yes.")}</p>
      )}

      {/* Always shown: guests can leave a message whatever (and in whichever order) they answer. */}
      <label className="form-field rsvp-message">
        <span>{t("A message for the couple (optional)")}</span>
        <textarea
          name="message"
          rows={3}
          maxLength={MESSAGE_MAX}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder={t("Wishes, a question, anything you'd like us to know")}
        />
      </label>

      <ErrorMessage error={error} />
      <button
        className="button button-primary rsvp-submit"
        type="submit"
        aria-busy={saving}
        disabled={
          saving ||
          (!fixed && (!status || ceremoniesOf(invitation).some((kind) => !ceremonyAnswers[kind]))) ||
          (askWho && who.length === 0) ||
          (offerPlusOne && (!bringsPlusOne || (bringsPlusOne === "yes" && !FULL_NAME.test(plusOneName.trim())))) ||
          (who.length > 0 && (!bringsChildren || (bringsChildren === "yes" && childMenus.length === 0)))
        }
      >
        {saving ? t("Sending...") : t("Send my answer")}
      </button>
      {invitation.answered && (
        <button className="button button-quiet" type="button" onClick={() => setEditing(false)}>
          {t("Keep my answer")}
        </button>
      )}
    </form>
  );
  return framed(form, true);
}
