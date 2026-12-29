"use client";

import { useRef, useState, type FormEvent } from "react";

import { api } from "@/lib/client/api";
import { EXISTING_ACCOUNT_MESSAGE, receiptsOf, type AddedMember, type Member } from "@/lib/domain/members";
import { locale, t, tServer } from "@/lib/i18n";

import { CopyButton } from "./CopyButton";
import { SmallDialog } from "./SmallDialog";

const ROLE_HINT: Record<Member["role"], string> = {
  admin: "Edits everything and manages members.",
  editor: "Edits everything, but can't manage members.",
  viewer: "Sees everything, changes nothing.",
};

/** What an account may do, as fields of the add form and of each row. */
export function AccessFields({
  role,
  receipts,
  roleLocked,
  roleHint,
  disabled,
  onChange,
}: {
  role: Member["role"];
  receipts: Member["receipts"];
  /** Your own access, or that of the wedding's owner. */
  roleLocked?: boolean;
  /** Why it is locked. */
  roleHint?: string;
  disabled?: boolean;
  onChange: (change: Partial<Pick<Member, "role" | "receipts">>) => void;
}) {
  const locked = disabled || role === "admin";
  const allowed = receiptsOf({ role, receipts });
  return (
    <>
      <label className="form-field">
        <span>{t("Role")}</span>
        <select
          value={role}
          disabled={roleLocked || disabled}
          onChange={(event) => onChange({ role: event.target.value as Member["role"] })}
        >
          <option value="admin">{t("Admin")}</option>
          <option value="editor">{t("Editor")}</option>
          <option value="viewer">{t("Viewer")}</option>
        </select>
        <small className="field-hint">{roleLocked ? roleHint : t(ROLE_HINT[role])}</small>
      </label>
      <div className="member-receipts">
        <label className="form-field checkbox-field">
          <input
            type="checkbox"
            checked={allowed !== "none"}
            disabled={locked}
            onChange={(event) => onChange({ receipts: event.target.checked ? "see" : "none" })}
          />
          <span>{t("Can see receipts")}</span>
        </label>
        <label className="form-field checkbox-field">
          <input
            type="checkbox"
            checked={allowed === "manage"}
            disabled={locked || role === "viewer"}
            onChange={(event) => onChange({ receipts: event.target.checked ? "manage" : "see" })}
          />
          <span>{t("Can add and remove receipts")}</span>
        </label>
      </div>
    </>
  );
}

/** A new account or, once the admin says it is the person they mean, someone who has one. */
export function AddMemberDialog({ onAdded, onClose }: { onAdded: (added: AddedMember) => void; onClose: () => void }) {
  const [username, setUsername] = useState("");
  const [access, setAccess] = useState<Pick<Member, "role" | "receipts">>({ role: "viewer", receipts: "none" });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  /** The username typed belongs to someone. */
  const [existing, setExisting] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!username.trim()) return setError(t("Fill in a username."));
    setSaving(true);
    setError(null);
    try {
      onAdded(
        await api<AddedMember>("/api/v1/members", {
          method: "POST",
          body: { username, role: access.role, receipts: receiptsOf(access), existing_account: existing },
        }),
      );
    } catch (saveError) {
      const { message } = saveError as Error;
      if (message === EXISTING_ACCOUNT_MESSAGE) setExisting(true);
      else setError(tServer(message));
      setSaving(false);
    }
  }

  return (
    <SmallDialog title={t("Add member")} isDirty={() => saving || username.trim() !== ""} onClose={onClose}>
      {(close) => (
        <form className="member-form" noValidate onSubmit={save}>
          <label className={`form-field${error ? " is-invalid" : ""}`}>
            <span>{t("Username")}</span>
            <input
              name="username"
              value={username}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={error !== null || undefined}
              onChange={(event) => {
                setUsername(event.target.value);
                setExisting(false);
              }}
            />
            <small className="field-hint">
              {t("Lowercase letters, digits, dot, dash or underscore. They sign in with it.")}
            </small>
          </label>
          <AccessFields {...access} onChange={(change) => setAccess((current) => ({ ...current, ...change }))} />
          <div role="status">
            {existing ? (
              <p className="inline-notice">
                {t(
                  "{name} already has an account. If this is the person you mean, add them: they keep their password and find this wedding on their Weddings page.",
                  { name: username.trim().toLowerCase() },
                )}
              </p>
            ) : (
              <small className="field-hint">
                {t("They get a temporary password that you send them. They choose their own when they sign in.")}
              </small>
            )}
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="link-dialog-actions">
            <button className="button button-secondary" type="button" onClick={close}>
              {t("Cancel")}
            </button>
            <button className="button button-primary" type="submit" disabled={saving} aria-busy={saving}>
              {existing ? t("Yes, add them") : t("Add member")}
            </button>
          </div>
        </form>
      )}
    </SmallDialog>
  );
}

/** The one time a temporary password shows, in a message ready to send. */
export function PasswordDialog({
  username,
  password,
  onClose,
}: {
  username: string;
  password: string;
  onClose: () => void;
}) {
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator.share === "function";
  const message = [
    t("Your account for our wedding plan: {url}", { url: window.location.origin }),
    t("Username: {username}", { username }),
    t("Temporary password: {password}", { password }),
    t("You choose your own password when you sign in. This one works for 30 days."),
  ].join("\n");

  async function share() {
    try {
      await navigator.share({ text: message });
    } catch {
      // Closed the share sheet: nothing to do.
    }
  }

  return (
    // Not closed by a tap outside until it was copied: the password is gone after that.
    <SmallDialog title={t("Password for {name}", { name: username })} isDirty={() => !copied} onClose={onClose}>
      {() => (
        <>
          <p>{t("Send this message to them now: the password can't be shown again.")}</p>
          <textarea
            ref={textRef}
            className="link-dialog-url"
            readOnly
            rows={7}
            value={message}
            aria-label={t("Message to send")}
            onFocus={(event) => event.currentTarget.select()}
          />
          <div className="link-dialog-actions">
            {canShare && (
              <button className="button button-secondary" type="button" onClick={share}>
                {t("Send message")}
              </button>
            )}
            <CopyButton text={message} label={t("Copy message")} source={textRef} onCopied={() => setCopied(true)} />
          </div>
        </>
      )}
    </SmallDialog>
  );
}

/** Under the name of someone who still uses a temporary password. */
export function PasswordNote({ expiresAt }: { expiresAt: number | null }) {
  // The page is open for minutes; the moment it loaded is close enough.
  const [now] = useState(() => Date.now());
  if (expiresAt === null) return null;
  if (expiresAt <= now) return <small className="is-expired">{t("Temporary password expired")}</small>;
  return (
    <small>
      {t("Temporary password, works until {date}", { date: new Date(expiresAt).toLocaleDateString(locale()) })}
    </small>
  );
}
