"use client";

import { useRef, useState, type FormEvent } from "react";

import { api } from "@/lib/client/api";
import type { Invite, NewInvite } from "@/lib/domain/invites";
import { receiptsOf, type Member } from "@/lib/domain/members";
import { locale, t, tServer } from "@/lib/i18n";

import { CopyButton } from "./CopyButton";
import { AccessFields } from "./MemberDialogs";
import { ConfirmDialog, SmallDialog } from "./SmallDialog";

/** Chooses what the invited person may do, then shows the link, the one time it can be read. */
export function InviteDialog({ onMade, onClose }: { onMade: (invite: Invite) => void; onClose: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [access, setAccess] = useState<Pick<Member, "role" | "receipts">>({ role: "viewer", receipts: "none" });
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const canShare = typeof navigator.share === "function";

  async function make(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const { invite, token } = await api<NewInvite>("/api/v1/invites", {
        method: "POST",
        body: { role: access.role, receipts: receiptsOf(access) },
      });
      onMade(invite);
      setUrl(`${window.location.origin}/invite/${token}`);
    } catch (failure) {
      setError(tServer((failure as Error).message));
    } finally {
      setSaving(false);
    }
  }

  async function share() {
    try {
      await navigator.share({ title: t("Invitation to our wedding plan"), url: url! });
      setCopied(true);
    } catch {
      // Closed the share sheet: nothing to do.
    }
  }

  return (
    // Not closed by a tap outside until the link was copied or sent: it is gone after that.
    <SmallDialog title={t("Invite by link")} isDirty={() => saving || (url !== null && !copied)} onClose={onClose}>
      {(close) =>
        url === null ? (
          <form className="member-form" noValidate onSubmit={make}>
            <AccessFields {...access} onChange={(change) => setAccess((current) => ({ ...current, ...change }))} />
            <small className="field-hint">
              {t(
                "Whoever opens the link first signs in or makes an account, and joins the wedding. It works once, for 7 days.",
              )}
            </small>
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
                {t("Make the link")}
              </button>
            </div>
          </form>
        ) : (
          <>
            <p>{t("Send the link only to the person you invite. It can't be shown again.")}</p>
            <input
              ref={inputRef}
              className="link-dialog-url"
              type="text"
              readOnly
              value={url}
              aria-label={t("Invite link")}
              onFocus={(event) => event.currentTarget.select()}
            />
            <div className="link-dialog-actions">
              {canShare && (
                <button className="button button-secondary" type="button" onClick={share}>
                  {t("Send link")}
                </button>
              )}
              <CopyButton text={url} label={t("Copy link")} source={inputRef} onCopied={() => setCopied(true)} />
            </div>
          </>
        )
      }
    </SmallDialog>
  );
}

const ROLE_NAME: Record<Invite["role"], string> = { admin: "Admin", editor: "Editor", viewer: "Viewer" };

/** The links nobody used yet; each can be cancelled. */
export function OpenInvites({ invites, onCancelled }: { invites: Invite[]; onCancelled: (id: number) => void }) {
  const [asking, setAsking] = useState<Invite | null>(null);
  if (!invites.length) return null;
  return (
    <section className="open-invites" aria-labelledby="open-invites-title">
      <h2 id="open-invites-title" className="wedding-list-title">
        {t("Invitations not used yet")}
      </h2>
      <ul className="invite-list list-frame">
        {invites.map((invite) => (
          <li className="invite" key={invite.id}>
            <div className="account-name">
              <strong>{t(ROLE_NAME[invite.role])}</strong>
              <small>
                {t("Works until {when}", {
                  when: new Date(invite.expires_at).toLocaleString(locale(), {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }),
                })}
              </small>
              {invite.role !== "admin" && invite.receipts !== "none" && (
                <small>{t(invite.receipts === "manage" ? "Can add and remove receipts" : "Can see receipts")}</small>
              )}
            </div>
            <button className="action-button delete" type="button" onClick={() => setAsking(invite)}>
              {t("Cancel the invitation")}
            </button>
          </li>
        ))}
      </ul>
      {asking && (
        <ConfirmDialog
          title={t("Cancel the invitation?")}
          text={t("The link stops working at once. You can make a new one at any time.")}
          action={t("Cancel the invitation")}
          danger
          onConfirm={async () => {
            await api(`/api/v1/invites/${asking.id}`, { method: "DELETE" });
            setAsking(null);
            onCancelled(asking.id);
          }}
          onClose={() => setAsking(null)}
        />
      )}
    </section>
  );
}
