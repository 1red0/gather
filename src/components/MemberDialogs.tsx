"use client";

import { useRef, useState, type FormEvent } from "react";

import { api } from "@/lib/client/api";
import { receiptsOf, type Member, type MemberPassword } from "@/lib/domain/members";
import { t, tServer } from "@/lib/i18n";

import { copyText } from "./RsvpLinkDialog";
import { SmallDialog } from "./SmallDialog";

const ROLE_HINT: Record<Member["role"], string> = {
  admin: "Edits everything and manages members.",
  editor: "Edits everything, but can't manage members.",
  viewer: "Sees everything, changes nothing.",
};

/** What an account may do, as fields of the add form and of each row. */
export function AccessFields({ role, receipts, roleLocked, roleHint, disabled, onChange }: {
  role: Member["role"];
  receipts: Member["receipts"];
  /** Your own access, or that of whoever made the wedding. */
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
        <select value={role} disabled={roleLocked || disabled} onChange={(event) => onChange({ role: event.target.value as Member["role"] })}>
          <option value="admin">{t("Admin")}</option>
          <option value="editor">{t("Editor")}</option>
          <option value="viewer">{t("Viewer")}</option>
        </select>
        <small className="field-hint">{roleLocked ? roleHint : t(ROLE_HINT[role])}</small>
      </label>
      <div className="member-receipts">
        <label className="form-field checkbox-field">
          <input type="checkbox" checked={allowed !== "none"} disabled={locked} onChange={(event) => onChange({ receipts: event.target.checked ? "see" : "none" })} />
          <span>{t("Can see receipts")}</span>
        </label>
        <label className="form-field checkbox-field">
          <input type="checkbox" checked={allowed === "manage"} disabled={locked || role === "viewer"} onChange={(event) => onChange({ receipts: event.target.checked ? "manage" : "see" })} />
          <span>{t("Can add and remove receipts")}</span>
        </label>
      </div>
    </>
  );
}

export function AddMemberDialog({ onAdded, onClose }: { onAdded: (added: MemberPassword) => void; onClose: () => void }) {
  const [username, setUsername] = useState("");
  const [access, setAccess] = useState<Pick<Member, "role" | "receipts">>({ role: "viewer", receipts: "none" });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!username.trim()) return setError(t("Fill in a username."));
    setSaving(true);
    setError(null);
    try {
      onAdded(await api<MemberPassword>("/api/v1/members", { method: "POST", body: { username, role: access.role, receipts: receiptsOf(access) } }));
    } catch (saveError) {
      setError(tServer((saveError as Error).message));
      setSaving(false);
    }
  }

  return (
    <SmallDialog title={t("Add member")} isDirty={() => saving || username.trim() !== ""} onClose={onClose}>
      {(close) => (
        <form className="member-form" noValidate onSubmit={save}>
          <label className={`form-field${error ? " is-invalid" : ""}`}>
            <span>{t("Username")}</span>
            <input name="username" value={username} autoComplete="off" autoCapitalize="none" spellCheck={false} aria-invalid={error !== null || undefined} onChange={(event) => setUsername(event.target.value)} />
            <small className="field-hint">{t("Lowercase letters, digits, dot, dash or underscore. They sign in with it.")}</small>
          </label>
          <AccessFields
            {...access}
            onChange={(change) => setAccess((current) => ({ ...current, ...change }))}
          />
          <small className="field-hint">{t("They get a temporary password that you send them. They choose their own when they sign in.")}</small>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="link-dialog-actions">
            <button className="button button-secondary" type="button" onClick={close}>{t("Cancel")}</button>
            <button className="button button-primary" type="submit" disabled={saving} aria-busy={saving}>{t("Add member")}</button>
          </div>
        </form>
      )}
    </SmallDialog>
  );
}

/** The one time a temporary password shows, in a message ready to send. */
export function PasswordDialog({ member, password, onClose }: MemberPassword & { onClose: () => void }) {
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator.share === "function";
  const message = [
    t("Your account for our wedding plan: {url}", { url: window.location.origin }),
    t("Username: {username}", { username: member.username }),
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
    <SmallDialog title={t("Password for {name}", { name: member.username })} isDirty={() => !copied} onClose={onClose}>
      {() => (
        <>
          <p>{t("Send this message to them now: the password can't be shown again.")}</p>
          <textarea ref={textRef} className="link-dialog-url" readOnly rows={7} value={message} aria-label={t("Message to send")} onFocus={(event) => event.currentTarget.select()} />
          <div className="link-dialog-actions">
            {canShare && <button className="button button-secondary" type="button" onClick={share}>{t("Send message")}</button>}
            <button className="button button-primary" type="button" onClick={async () => setCopied(await copyText(message, textRef.current))}>
              {copied ? t("Copied") : t("Copy message")}
            </button>
          </div>
        </>
      )}
    </SmallDialog>
  );
}
