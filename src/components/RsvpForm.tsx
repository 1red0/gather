"use client";

import { useParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { formatDate } from "@/lib/client/format";
import { t, tn, tServer } from "@/lib/i18n";

import { EventInfo, InvitationPlaces, hasEventDetails, type EventDetails, type InvitationPlace } from "./EventInfo";
import { ChildrenPicker, resizeMenus, type ChildMenu } from "./ChildrenPicker";
import { MenuChoice, MenuIcon } from "./MenuIcon";
import { LanguageSwitch } from "./Language";

interface InvitedGuest {
  id: number;
  name: string;
  menu_type: "standard" | "vegetarian";
  rsvp_status: "yes" | "no" | "pending";
  always_attending: boolean;
}

interface Invitation {
  guests: InvitedGuest[];
  responded_at: number | null;
  answered: boolean;
  change_deadline: string | null;
  can_change: boolean;
  event?: EventDetails;
  /** The ceremonies this invitation's guests attend, then the party. */
  places?: InvitationPlace[];
  /** Their answer for each ceremony on the invitation. */
  ceremony_answers?: Partial<Record<Ceremony, Answer | null>>;
  /** Children coming: what the couple entered, or the guests' own answer. */
  children_count?: number;
  /** Each child's menu, one per child. */
  children_menus?: ChildMenu[];
  /** A single guest, who may bring a plus-one, named here. */
  plus_one_allowed?: boolean;
  plus_one?: { id: number; name: string; menu_type: "standard" | "vegetarian" } | null;
  /** The message they left the couple. */
  message?: string | null;
}

/** Longest message a guest can leave (the server's MAX_RSVP_MESSAGE_LENGTH). */
const MESSAGE_MAX = 1000;

const CHILD_MENU_LABEL: Record<ChildMenu, string> = { child: "children's standard menu", vegetarian: "children's vegetarian menu" };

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
  if (!response.ok) throw new Error(data?.detail ? tServer(data.detail) : t("Something went wrong. Please try again."));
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

/** The page a guest opens from their private link to answer the invitation. */
export function RsvpForm() {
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
  // Guests who already answered see their answer first, and edit on request.
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    request(token)
      .then((loaded) => {
        setInvitation(loaded);
        const current = loaded.guests[0]?.rsvp_status;
        if (loaded.answered && (current === "yes" || current === "no")) setStatus(current);
        if (loaded.answered) {
          setCeremonyAnswers(
            Object.fromEntries(Object.entries(loaded.ceremony_answers ?? {}).filter(([, answer]) => answer)) as Partial<Record<Ceremony, Answer>>,
          );
        }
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
      })
      .catch((loadError) => setError((loadError as Error).message));
  }, [token]);

  /** "Yes" starts at one child (or what was there); "No" brings none. */
  function chooseChildren(answer: Answer) {
    setBringsChildren(answer);
    if (answer === "yes" && childMenus.length === 0) setChildMenus(["child"]);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    // The couple and godparents always attend; they only choose menus.
    const always = invitation?.guests.some((guest) => guest.always_attending);
    const answer = always ? "yes" : status;
    if (!answer || !invitation) return;
    const ceremonies = Object.fromEntries(ceremoniesOf(invitation).map((kind) => [kind, always ? "yes" : ceremonyAnswers[kind]]));
    const body: Record<string, unknown> = { status: answer, menus, ceremonies, message: message.trim() || null };
    // Coming anywhere (the party or a ceremony): a plus-one and children come along to every place they said yes to.
    const anywhere = answer === "yes" || Object.values(ceremonies).includes("yes");
    body.children_menus = anywhere && bringsChildren === "yes" ? childMenus : [];
    if (invitation.plus_one_allowed) {
      body.plus_one = anywhere && bringsPlusOne === "yes" ? { name: plusOneName.trim().replace(/\s+/g, " "), menu_type: plusOneMenu } : null;
    }
    setSaving(true);
    setError(null);
    try {
      setInvitation(await request(token, body));
      setStatus(answer);
      setEditing(false);
      // The thank-you card is short: show it from the top, not half scrolled.
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (saveError) {
      setError((saveError as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (!invitation) {
    return (
      <div className="rsvp-card">
        <LanguageSwitch className="card-lang" />
        <p className="eyebrow">{t("YOU'RE INVITED")}</p>
        {error ? <p className="form-error">{error}</p> : <p className="page-description">{t("Opening your invitation…")}</p>}
      </div>
    );
  }

  // Full names: the list may hold "Surname Given" or "Given Surname".
  const names = invitation.guests.map((guest) => guest.name).join(" & ");
  const fixed = invitation.guests.some((guest) => guest.always_attending);
  // The answer deadline (30 days before the wedding), while it is still ahead.
  const respondBy =
    invitation.change_deadline && localToday() <= invitation.change_deadline ? invitation.change_deadline : null;

  if (!invitation.answered && !invitation.can_change) {
    // The respond-by date has passed without an answer: the couple takes it from here.
    return (
      <div className="rsvp-card">
        <LanguageSwitch className="card-lang" />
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
      </div>
    );
  }

  if (!editing) {
    // Their answer as stored: coming (with menus) or not, per place when there are ceremonies.
    const party = invitation.guests[0]?.rsvp_status !== "no";
    const kinds = ceremoniesOf(invitation);
    const coming = party || kinds.some((kind) => invitation.ceremony_answers?.[kind] === "yes");
    const people = [...invitation.guests, ...(invitation.plus_one ? [invitation.plus_one] : [])];
    return (
      <div className="rsvp-card rsvp-done">
        <LanguageSwitch className="card-lang" />
        <span className={`rsvp-check${coming ? "" : " is-declined"}`} aria-hidden="true">{coming ? "✓" : "✕"}</span>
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
              {(party ? people : invitation.plus_one ? people : []).map((guest) => (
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
            {t("You have already answered. Answers can no longer be changed here in the last 30 days before the wedding; if something has changed, please let the couple know.")}
          </p>
        )}
      </div>
    );
  }

  // Coming to at least one place: then they may bring a plus-one and children, who come along everywhere they said yes.
  const comingAnywhere = fixed || status === "yes" || ceremoniesOf(invitation).some((kind) => ceremonyAnswers[kind] === "yes");
  const atParty = fixed || status === "yes";

  return (
    <form className="rsvp-card" onSubmit={submit}>
      <LanguageSwitch className="card-lang" />
      <p className="eyebrow">{t("YOU'RE INVITED")}</p>
      {/* No comma after the names; one guest gets the singular greeting ("Dragă"). */}
      <h1>{invitation.guests.length > 1 ? t("Dear {names}", { names }) : t("Dear {name}", { name: names })}</h1>
      <p className="page-description">
        {invitation.answered ? t("You have already answered; you can change it here.") : t("Will you celebrate with us?")}
      </p>
      {respondBy && <p className="rsvp-deadline">{t("You can respond until {date}.", { date: formatDate(respondBy) })}</p>}
      <Places invitation={invitation} />

      {!fixed && ceremoniesOf(invitation).length > 0 && (
        <div className="rsvp-places-choice">
          {[...ceremoniesOf(invitation), "restaurant" as const].map((kind) => {
            const value = kind === "restaurant" ? status : (ceremonyAnswers[kind] ?? "");
            const set = (answer: Answer) =>
              kind === "restaurant" ? setStatus(answer) : setCeremonyAnswers((current) => ({ ...current, [kind]: answer }));
            return (
              <fieldset key={kind} className="rsvp-choice is-compact">
                <legend>{t(PLACE_QUESTION[kind])}</legend>
                {(["yes", "no"] as const).map((answer) => (
                  <label key={answer} className={value === answer ? "is-checked" : undefined}>
                    <input type="radio" name={`answer-${kind}`} value={answer} checked={value === answer} onChange={() => set(answer)} required />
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
            <input type="radio" name="status" value="yes" checked={status === "yes"} onChange={() => setStatus("yes")} required />
            <span>{invitation.guests.length > 1 ? t("Yes, we'll be there") : t("Yes, I'll be there")}</span>
          </label>
          <label className={status === "no" ? "is-checked" : undefined}>
            <input type="radio" name="status" value="no" checked={status === "no"} onChange={() => setStatus("no")} />
            <span>{invitation.guests.length > 1 ? t("Sorry, we can't make it") : t("Sorry, I can't make it")}</span>
          </label>
        </fieldset>
      )}

      {(status === "yes" || fixed) && (
        <fieldset className="rsvp-menus">
          <legend>{t("Menu")}</legend>
          {invitation.guests.map((guest) => (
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

      {comingAnywhere && invitation.plus_one_allowed && (
        <fieldset className="rsvp-plus-one">
          <legend>{t("Are you bringing a plus-one?")}</legend>
          <div className="rsvp-choice is-compact">
            {(["yes", "no"] as const).map((answer) => (
              <label key={answer} className={bringsPlusOne === answer ? "is-checked" : undefined}>
                <input type="radio" name="plus_one" value={answer} checked={bringsPlusOne === answer} onChange={() => setBringsPlusOne(answer)} required />
                <span>{answer === "yes" ? t("Yes, I'm bringing someone") : t("No, I'm coming alone")}</span>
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
                  <small className="field-hint">{t("Please write the plus-one's full name (first and last name)")}</small>
                )}
              </label>
              {atParty && (
                <div className="form-field">
                  <span>{t("Their menu")}</span>
                  <MenuChoice name="plus_one_menu" label={t("Their menu")} value={plusOneMenu} options={guestMenuOptions()} onChange={setPlusOneMenu} />
                </div>
              )}
            </>
          )}
        </fieldset>
      )}

      {comingAnywhere && (
        <fieldset className="rsvp-children">
          <legend>{t("Are you bringing children?")}</legend>
          <div className="rsvp-choice is-compact">
            {(["yes", "no"] as const).map((answer) => (
              <label key={answer} className={bringsChildren === answer ? "is-checked" : undefined}>
                <input type="radio" name="children" value={answer} checked={bringsChildren === answer} onChange={() => chooseChildren(answer)} required />
                <span>{answer === "yes" ? t("Yes") : t("No")}</span>
              </label>
            ))}
          </div>
          {bringsChildren === "yes" && (
            <ChildrenPicker menus={childMenus} onChange={setChildMenus} min={1} label={t("How many children?")} idPrefix="rsvp-children" withMenus={atParty} />
          )}
        </fieldset>
      )}

      {comingAnywhere && ceremoniesOf(invitation).length > 0 && (invitation.plus_one_allowed || bringsChildren === "yes") && (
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

      {error && <p className="form-error" role="alert">{error}</p>}
      <button
        className="button button-primary rsvp-submit"
        type="submit"
        aria-busy={saving}
        disabled={
          saving ||
          (!fixed && (!status || ceremoniesOf(invitation).some((kind) => !ceremonyAnswers[kind]))) ||
          (comingAnywhere && invitation.plus_one_allowed && (!bringsPlusOne || (bringsPlusOne === "yes" && !FULL_NAME.test(plusOneName.trim())))) ||
          (comingAnywhere && (!bringsChildren || (bringsChildren === "yes" && childMenus.length === 0)))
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
}
