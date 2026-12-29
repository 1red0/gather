"use client";

import { useEffect, useRef, useState, type FormEvent, type InputHTMLAttributes } from "react";

import { api } from "@/lib/client/api";
import { askToInstall, useWayToInstall } from "@/lib/client/installed";
import { shownLettering, shownLook, shownMaterial, shownPalette } from "@/lib/client/theme";
import { undoChange } from "@/lib/client/undo";
import {
  loadLettering,
  loadLook,
  loadMaterial,
  loadPalette,
  pickLettering,
  pickLook,
  pickMaterial,
  pickPalette,
} from "@/lib/client/wedding-appearance";
import { t, tServer } from "@/lib/i18n";

import { DeleteAccount } from "./DeleteAccount";
import { ConfirmWithGoogleButton, GoogleMark, GoogleResult, googleProblem } from "./GoogleSignIn";
import { InvitationSettings } from "./InvitationSettings";
import { LookPicker } from "./LookPicker";
import { PageTitle } from "./PageTitle";
import { PalettePicker } from "./PalettePicker";
import { useCanEdit, usePlanner } from "./PlannerContext";
import { PrivacyLink } from "./PrivacyLink";
import { SettingsGroup, SettingsRow } from "./SettingsRow";
import { WeddingStoragePanel } from "./Storage";
import { LetteringPicker, MaterialPicker } from "./StylePickers";
import { ThemeSwitch } from "./ThemeSwitch";
import { useToast } from "./Toast";
import { useHydrated } from "./useHydrated";

/** How this person can sign in (GET /api/auth/google/link). */
interface SignInMethods {
  /** Whether this server knows Google at all. */
  available: boolean;
  /** The account's email; the Google account's while one is linked. */
  email: string | null;
  linked: boolean;
  has_password: boolean;
  /** Whether they have just shown Google it's them, to choose a first password. */
  confirmed: boolean;
}

/** What each person sets for themselves, view-only accounts included, and the wedding's colours for those who can edit. */
export function Settings() {
  const canEdit = useCanEdit();
  const { demo, isAdmin, isMaster, username, wedding } = usePlanner();
  const [methods, setMethods] = useState<SignInMethods | null>(null);

  useEffect(() => {
    if (demo) return;
    api<SignInMethods>("/api/auth/google/link")
      .then(setMethods)
      // Without an answer the page still offers what everyone has: a password to change.
      .catch(() => {});
  }, [demo]);

  return (
    <section className="page-content" aria-labelledby="settings-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("ACCOUNT")}</p>
          <PageTitle id="settings-title">{t("Settings")}</PageTitle>
          <p className="page-description">{t("How the app and the invitations look, and how you sign in.")}</p>
        </div>
      </div>
      {canEdit && (
        <SettingsGroup
          id="wedding-settings"
          icon="rings"
          title={t("The wedding")}
          description={t("The same for everyone in it.")}
        >
          <WeddingColours />
          <AppLook />
          <AppLettering />
          <AppMaterial />
          {wedding && <InvitationSettings key={wedding.id} />}
          {isAdmin && wedding && <WeddingStoragePanel />}
        </SettingsGroup>
      )}
      <SettingsGroup
        id="account-settings"
        icon="accounts"
        title={demo ? t("This device") : t("Your account")}
        description={demo ? t("What you pick here is only yours.") : t("Yours, whichever wedding is open.")}
      >
        <Appearance />
        {!demo && (
          <>
            <InstallApp />
            {username !== null && <Username username={username} />}
            {methods && (
              <Email
                email={methods.email}
                linked={methods.linked}
                onSaved={(email) => setMethods({ ...methods, email })}
              />
            )}
            {methods && (methods.available || methods.linked) && (
              <GoogleAccount methods={methods} onUnlinked={() => setMethods({ ...methods, linked: false })} />
            )}
            {methods && !methods.has_password && !methods.confirmed ? (
              <ConfirmWithGoogle available={methods.available} />
            ) : (
              <ChangePassword
                hasPassword={methods?.has_password ?? true}
                onSaved={() => setMethods((current) => current && { ...current, has_password: true })}
              />
            )}
            <DeleteAccount />
          </>
        )}
      </SettingsGroup>
      {isMaster && (
        <SettingsGroup
          id="app-settings"
          icon="settings"
          title={t("The whole app")}
          description={t("Only the master account sees this.")}
        >
          <AppContact />
        </SettingsGroup>
      )}
      <PrivacyLink />
    </section>
  );
}

function Appearance() {
  return (
    <SettingsRow
      id="appearance"
      title={t("Appearance")}
      hint={t("System follows your phone's or computer's setting. The choice is kept only on this device.")}
    >
      <ThemeSwitch labelledBy="appearance-title" />
    </SettingsRow>
  );
}

/** How to put the app on this device; nothing once it is there. */
function InstallApp() {
  const way = useWayToInstall();
  if (!way) return null;
  return (
    <SettingsRow
      id="install-app"
      title={t("Gather as an app")}
      hint={t("Opens from its own icon, without the browser's bars. It needs the internet, as it does here.")}
    >
      {way === "button" && (
        <button className="button button-secondary" type="button" onClick={askToInstall}>
          {t("Install the app")}
        </button>
      )}
      {way === "iphone" && (
        <p className="settings-steps">
          {t(
            "Tap the browser's Share button, then “Add to Home Screen”. The first time you open the app from there, sign in again.",
          )}
        </p>
      )}
      {way === "menu" && (
        <p className="settings-steps">
          {t(
            "Look in the browser's menu for “Install” or “Add to Home screen”; in Safari on a Mac, for “Add to Dock”.",
          )}
        </p>
      )}
    </SettingsRow>
  );
}

/** Saves a choice that shows at once for the whole wedding, and offers Undo. */
function useSharedPick<T>(
  shown: () => T,
  save: (choice: T) => Promise<number | null>,
  reload: () => Promise<void>,
  changed: string,
) {
  const showToast = useToast();

  async function pick(choice: T) {
    if (choice === shown()) return;
    try {
      const changeId = await save(choice);
      if (changeId === null) return;
      showToast(changed, false, { label: t("Undo"), onClick: () => undo(changeId) });
    } catch (error) {
      showToast(tServer((error as Error).message), true);
    }
  }

  async function undo(changeId: number) {
    try {
      await undoChange(changeId);
      await reload();
      showToast(t("Change undone."));
    } catch (error) {
      showToast(tServer((error as Error).message), true);
    }
  }

  return pick;
}

/** The wedding's palette, the same for everyone. */
function WeddingColours() {
  const pick = useSharedPick(shownPalette, pickPalette, loadPalette, t("Wedding colours changed."));
  return (
    <SettingsRow
      id="wedding-colours"
      title={t("Wedding colours")}
      hint={t("Everyone sees them: in the app, on your guests' invitations and in the PDFs.")}
    >
      <PalettePicker labelledBy="wedding-colours-title" onPick={pick} />
    </SettingsRow>
  );
}

/** The plants the app is decorated with, the same for everyone in the wedding. */
function AppLook() {
  const pick = useSharedPick(shownLook, pickLook, loadLook, t("The app's look was changed."));
  return (
    <SettingsRow
      id="app-look"
      title={t("The app's look")}
      hint={t("Everyone in this wedding sees it. Your guests' invitation has its own drawing.")}
    >
      <LookPicker labelledBy="app-look-title" onPick={pick} />
    </SettingsRow>
  );
}

/** How much is in calligraphic letters, with any look. */
function AppLettering() {
  const pick = useSharedPick(shownLettering, pickLettering, loadLettering, t("The app's lettering was changed."));
  return (
    <SettingsRow
      id="app-lettering"
      title={t("The app's lettering")}
      hint={t(
        "How much is in calligraphic letters, with any look. In the PDFs only the titles are. Everyone in this wedding sees it.",
      )}
    >
      <LetteringPicker labelledBy="app-lettering-title" onPick={pick} />
    </SettingsRow>
  );
}

/** What pages and cards look made of, with any look. */
function AppMaterial() {
  const pick = useSharedPick(shownMaterial, pickMaterial, loadMaterial, t("The app's material was changed."));
  return (
    <SettingsRow
      id="app-material"
      title={t("The app's material")}
      hint={t("What the pages and the cards look made of, with any look. Everyone in this wedding sees it.")}
    >
      <MaterialPicker labelledBy="app-material-title" onPick={pick} />
    </SettingsRow>
  );
}

/** One thing about the account that its person changes by itself. `onSave` answers with what was stored. */
function AccountField({
  id,
  title,
  label,
  hint,
  value,
  saveLabel,
  onSave,
  ...input
}: {
  id: string;
  title: string;
  label: string;
  hint: string;
  value: string;
  saveLabel: string;
  onSave: (typed: string) => Promise<string>;
} & Pick<InputHTMLAttributes<HTMLInputElement>, "type" | "autoComplete" | "maxLength" | "readOnly">) {
  const [invalid, setInvalid] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  function refuse(message: string) {
    setInvalid(true);
    setError(message);
    field.current?.focus();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const typed = field.current?.value.trim();
    if (!typed) return refuse(t("Fill in the fields marked in red."));
    setSaving(true);
    setInvalid(false);
    setError(null);
    try {
      const saved = await onSave(typed);
      // As it was stored: in lower case.
      if (field.current) field.current.value = saved;
    } catch (saveError) {
      refuse(tServer((saveError as Error).message));
    } finally {
      setSaving(false);
    }
  }

  return (
    <SettingsRow id={id} title={title} hint={hint}>
      <form className="settings-form" method="post" noValidate onSubmit={save}>
        <label className={`form-field${invalid ? " is-invalid" : ""}`}>
          <span>{label}</span>
          {/* Starts over when something else changes the value, such as linking Google. */}
          <input
            key={value}
            name={id}
            autoCapitalize="none"
            spellCheck={false}
            defaultValue={value}
            ref={field}
            aria-describedby={`${id}-hint`}
            aria-invalid={invalid || undefined}
            onChange={() => setInvalid(false)}
            {...input}
          />
        </label>
        {!input.readOnly && (
          <button className="button button-primary" type="submit" disabled={saving} aria-busy={saving}>
            {saving ? t("Saving...") : saveLabel}
          </button>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </SettingsRow>
  );
}

/** The name this person signs in with, and which the others in their weddings see. */
function Username({ username }: { username: string }) {
  const showToast = useToast();
  const { reloadAccount } = usePlanner();

  async function save(typed: string) {
    const saved = await api<{ username: string }>("/api/auth/username", { method: "PUT", body: { username: typed } });
    // The menu shows it.
    reloadAccount();
    showToast(t("Username saved."));
    return saved.username;
  }

  return (
    <AccountField
      id="username"
      title={t("Username")}
      label={t("Your username")}
      hint={t(
        "3-64 characters: letters, digits, dot, dash or underscore. The people in your weddings see it. If you sign in with a password, use the new one from then on.",
      )}
      value={username}
      saveLabel={t("Save username")}
      onSave={save}
      autoComplete="username"
      maxLength={64}
    />
  );
}

/** The email that keeps this person from ending up with a second account. */
function Email({
  email,
  linked,
  onSaved,
}: {
  email: string | null;
  linked: boolean;
  onSaved: (email: string) => void;
}) {
  const showToast = useToast();
  const { reloadAccount } = usePlanner();

  async function save(typed: string) {
    const saved = await api<{ email: string }>("/api/auth/email", { method: "PUT", body: { email: typed } });
    onSaved(saved.email);
    // The notice on the dashboard goes by it.
    reloadAccount();
    showToast(t("Email saved."));
    return saved.email;
  }

  return (
    <AccountField
      id="email"
      title={t("Email")}
      label={t("Your email")}
      hint={
        linked
          ? t("This is the email of your linked Google account. To change it, unlink Google first.")
          : t("Nothing is sent to it. It makes sure nobody, you included, makes a second account with it.")
      }
      value={email ?? ""}
      saveLabel={t("Save email")}
      onSave={save}
      type="email"
      autoComplete="email"
      maxLength={254}
      readOnly={linked}
    />
  );
}

interface Contact {
  name: string | null;
  email: string | null;
}

/** Who runs the app, as everyone reads it in the privacy notice. Only for the master account. */
function AppContact() {
  const showToast = useToast();
  const [contact, setContact] = useState<Contact | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const emailField = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    api<Contact>("/api/v1/contact")
      .then((loaded) => !cancelled && setContact(loaded))
      .catch((failure) => !cancelled && setError(tServer((failure as Error).message)));
    return () => {
      cancelled = true;
    };
  }, []);

  function refuse(message: string) {
    setInvalid(true);
    setError(message);
    emailField.current?.focus();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const typed = new FormData(event.currentTarget);
    const email = String(typed.get("contact_email") ?? "").trim();
    if (!email) return refuse(t("Fill in the fields marked in red."));
    setSaving(true);
    setInvalid(false);
    setError(null);
    try {
      setContact(
        await api<Contact>("/api/v1/contact", {
          method: "PUT",
          body: { name: String(typed.get("contact_name") ?? ""), email },
        }),
      );
      showToast(t("Contact saved."));
    } catch (saveError) {
      refuse(tServer((saveError as Error).message));
    } finally {
      setSaving(false);
    }
  }

  return (
    <SettingsRow
      id="contact"
      title={t("Contact in the privacy notice")}
      hint={t(
        "Anyone can read both in the privacy notice. A wedding's admins also see the email when they need more storage.",
      )}
    >
      {!contact && error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {contact && (
        <form className="settings-form" method="post" noValidate onSubmit={save}>
          <label className="form-field">
            <span>{t("Who is responsible for the app")}</span>
            <input name="contact_name" autoComplete="off" maxLength={120} defaultValue={contact.name ?? ""} />
            <small className="field-hint">
              {t("The full name of a person, or a company. The notice has to name someone.")}
            </small>
          </label>
          <label className={`form-field${invalid ? " is-invalid" : ""}`}>
            <span>{t("Contact email")}</span>
            <input
              name="contact_email"
              type="email"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={254}
              defaultValue={contact.email ?? ""}
              ref={emailField}
              aria-invalid={invalid || undefined}
              onChange={() => setInvalid(false)}
            />
          </label>
          <button className="button button-primary" type="submit" disabled={saving} aria-busy={saving}>
            {saving ? t("Saving...") : t("Save contact")}
          </button>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </form>
      )}
    </SettingsRow>
  );
}

/** Linking a Google account, to sign in without the password, and unlinking it. */
function GoogleAccount({
  methods: { available, email, linked, has_password },
  onUnlinked,
}: {
  methods: SignInMethods;
  onUnlinked: () => void;
}) {
  const showToast = useToast();
  const [invalid, setInvalid] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const passwordField = useRef<HTMLInputElement>(null);

  /** Back from Google: says how it went, once. */
  function tellResult(result: string | null) {
    if (result === null) return;
    const problem = googleProblem(result);
    if (problem) showToast(problem, true);
    else if (result === "linked") showToast(t("Google account linked. You can sign in with it from now on."));
    else if (result === "confirmed")
      showToast(t("Google confirmed it's you. You can now choose a password or delete your account."));
    window.history.replaceState(null, "", window.location.pathname);
  }

  function refuse(message: string) {
    setInvalid(true);
    setError(message);
    passwordField.current?.focus();
  }

  async function link(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("google_password") ?? "");
    if (!password) return refuse(t("Fill in the fields marked in red."));
    setBusy(true);
    setInvalid(false);
    setError(null);
    try {
      const { url } = await api<{ url: string }>("/api/auth/google/link", {
        method: "POST",
        body: { current_password: password },
      });
      window.location.assign(url);
    } catch (linkError) {
      const message = (linkError as Error).message;
      if (message === "Current password is incorrect") refuse(tServer(message));
      else setError(tServer(message));
      setBusy(false);
    }
  }

  async function unlink() {
    setBusy(true);
    try {
      await api("/api/auth/google/link", { method: "DELETE" });
      onUnlinked();
      showToast(t("Google account unlinked."));
    } catch (unlinkError) {
      showToast(tServer((unlinkError as Error).message), true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SettingsRow
      id="google"
      title={t("Sign in with Google")}
      hint={
        !linked
          ? t("Link your Google account to sign in without a password. Your password keeps working too.")
          : has_password
            ? t("You can sign in with this Google account or with your password.")
            : t("This is the only way you sign in. To unlink it, choose a password first.")
      }
    >
      <GoogleResult onRead={tellResult} />
      {!linked ? (
        <form className="settings-form" method="post" noValidate onSubmit={link}>
          <label className={`form-field${invalid ? " is-invalid" : ""}`}>
            <span>{t("Current password")}</span>
            <input
              name="google_password"
              type="password"
              autoComplete="current-password"
              ref={passwordField}
              aria-invalid={invalid || undefined}
              onChange={() => setInvalid(false)}
            />
          </label>
          <button className="button button-secondary" type="submit" disabled={busy || !available} aria-busy={busy}>
            <GoogleMark />
            {t("Link Google")}
          </button>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </form>
      ) : (
        <div className="settings-form">
          <p className="google-account">
            <GoogleMark />
            <span>{email}</span>
          </p>
          <button
            className="button button-secondary"
            type="button"
            onClick={unlink}
            disabled={busy || !has_password}
            aria-busy={busy}
          >
            {t("Unlink Google")}
          </button>
        </div>
      )}
    </SettingsRow>
  );
}

const MIN_PASSWORD = 10;

type Field = "current_password" | "new_password" | "repeat_password";

/** Someone who only signs in with Google does so once more before choosing a password: a browser left signed in is not enough. */
function ConfirmWithGoogle({ available }: { available: boolean }) {
  return (
    <SettingsRow
      id="choose-password"
      title={t("Choose a password")}
      hint={t("You have no password: you sign in with Google. To add one, first confirm with Google that it's you.")}
    >
      <ConfirmWithGoogleButton disabled={!available} />
    </SettingsRow>
  );
}

/** Changes the password, or sets the first one of someone who signs in with Google. */
function ChangePassword({ hasPassword, onSaved }: { hasPassword: boolean; onSaved: () => void }) {
  const showToast = useToast();
  const hydrated = useHydrated();
  const { username } = usePlanner();
  const form = useRef<HTMLFormElement>(null);
  const [invalid, setInvalid] = useState<readonly Field[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  /** Marks fields in red, says why, and moves to the first one. */
  function refuse(fields: readonly Field[], message: string) {
    setInvalid(fields);
    setError(message);
    (form.current?.elements.namedItem(fields[0]) as HTMLInputElement | null)?.focus();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const values = new FormData(target);
    const value = (field: Field) => String(values.get(field) ?? "");

    const empty = (["current_password", "new_password", "repeat_password"] as const).filter(
      (field) => !value(field) && (hasPassword || field !== "current_password"),
    );
    if (empty.length) return refuse(empty, t("Fill in the fields marked in red."));
    if (value("new_password").length < MIN_PASSWORD)
      return refuse(["new_password"], tServer("Password must be at least 10 characters"));
    if (value("new_password") !== value("repeat_password"))
      return refuse(["repeat_password"], t("The two new passwords are not the same."));

    setSaving(true);
    setInvalid([]);
    setError(null);
    try {
      await api("/api/auth/password", {
        method: "PUT",
        body: {
          ...(hasPassword && { current_password: value("current_password") }),
          new_password: value("new_password"),
        },
      });
      target.reset();
      showToast(
        hasPassword
          ? t("Password changed. Other devices were signed out.")
          : t("Password saved. Other devices were signed out."),
      );
      onSaved();
    } catch (saveError) {
      const message = (saveError as Error).message;
      if (message === "Current password is incorrect") refuse(["current_password"], tServer(message));
      else setError(tServer(message));
    } finally {
      setSaving(false);
    }
  }

  const field = (name: Field, label: string, autoComplete: string, hint?: string) => (
    <label className={`form-field${invalid.includes(name) ? " is-invalid" : ""}`}>
      <span>{label}</span>
      <input
        name={name}
        type="password"
        autoComplete={autoComplete}
        aria-invalid={invalid.includes(name) || undefined}
        onChange={() =>
          setInvalid((current) => (current.includes(name) ? current.filter((other) => other !== name) : current))
        }
      />
      {hint && <small className="field-hint">{hint}</small>}
    </label>
  );

  return (
    <SettingsRow
      id="change-password"
      title={hasPassword ? t("Change password") : t("Choose a password")}
      hint={
        hasPassword
          ? t(
              "You stay signed in here. Every other device using this account is signed out and needs the new password.",
            )
          : t(
              "You can then also sign in with your username, {username}, and this password. Your other devices are signed out.",
              { username: username ?? "" },
            )
      }
    >
      {/* As on the sign-in form: the button waits for the page's script, and
          method="post" keeps the passwords out of the address even then. */}
      <form className="settings-form" method="post" noValidate ref={form} onSubmit={save}>
        {/* Tells password managers which account to update. */}
        <input name="username" type="text" autoComplete="username" value={username ?? ""} readOnly hidden />
        {hasPassword && field("current_password", t("Current password"), "current-password")}
        {field("new_password", t("New password"), "new-password", t("At least 10 characters."))}
        {field("repeat_password", t("Repeat the new password"), "new-password")}
        <button className="button button-primary" type="submit" disabled={saving || !hydrated} aria-busy={saving}>
          {saving ? t("Saving...") : hasPassword ? t("Change password") : t("Save password")}
        </button>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </SettingsRow>
  );
}
