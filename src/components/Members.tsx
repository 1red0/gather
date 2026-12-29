"use client";

import { useEffect, useState } from "react";

import { api } from "@/lib/client/api";
import { formatDateTime } from "@/lib/client/format";
import type { Invite } from "@/lib/domain/invites";
import type { AddedMember, Member, MemberChange, MemberPassword } from "@/lib/domain/members";
import { t, tServer } from "@/lib/i18n";

import { NavIcon } from "./Icons";
import { InviteDialog, OpenInvites } from "./InviteDialogs";
import { Loading } from "./Loading";
import { AccessFields, AddMemberDialog, PasswordDialog, PasswordNote } from "./MemberDialogs";
import { PageTitle } from "./PageTitle";
import { usePlanner } from "./PlannerContext";
import { ConfirmDialog } from "./SmallDialog";
import { useToast } from "./Toast";

const byName = (a: Member, b: Member) => a.username.localeCompare(b.username);

/** Everyone with an account and what they may do; each choice is saved at once. Only for admins. */
export function Members() {
  const showToast = useToast();
  const { isAdmin, isMaster, username, reloadAccount } = usePlanner();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [asking, setAsking] = useState<{ about: "password" | "owner" | "remove"; member: Member } | null>(null);
  const [made, setMade] = useState<MemberPassword | null>(null);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    Promise.all([api<Member[]>("/api/v1/members"), api<Invite[]>("/api/v1/invites")])
      .then(([loaded, open]) => {
        if (cancelled) return;
        setMembers(loaded);
        setInvites(open);
      })
      .catch((error) => !cancelled && showToast(tServer((error as Error).message), true));
    return () => {
      cancelled = true;
    };
  }, [isAdmin, showToast]);

  const put = (saved: Member) =>
    setMembers((current) => [...(current ?? []).filter((other) => other.id !== saved.id), saved].sort(byName));

  async function save(member: Member, change: MemberChange, undoing = false) {
    setBusy(true);
    try {
      const saved = await api<Member>(`/api/v1/members/${member.id}`, { method: "PATCH", body: change });
      put(saved);
      // Your own receipts permission shows or hides files on the other pages.
      if (saved.username === username) reloadAccount();
      if (undoing) return showToast(t("Change undone."));
      const before: MemberChange = { receipts: member.receipts, ...(change.role && { role: member.role }) };
      showToast(t("Permissions of {name} changed.", { name: member.username }), false, {
        label: t("Undo"),
        onClick: () => save(saved, before, true),
      });
    } catch (error) {
      showToast(tServer((error as Error).message), true);
    } finally {
      setBusy(false);
    }
  }

  /** Shows the password in place of the dialog that made it. */
  function showPassword(result: MemberPassword) {
    put(result.member);
    setAdding(false);
    setAsking(null);
    setMade(result);
  }

  function added({ member, password }: AddedMember) {
    if (password !== null) return showPassword({ member, password });
    put(member);
    setAdding(false);
    showToast(t("{name} was added.", { name: member.username }));
  }

  async function handOver(member: Member) {
    setMembers(await api<Member[]>(`/api/v1/members/${member.id}/owner`, { method: "POST" }));
    setAsking(null);
    showToast(t("The wedding is now {name}'s.", { name: member.username }));
  }

  async function remove(member: Member) {
    await api(`/api/v1/members/${member.id}`, { method: "DELETE" });
    setMembers((current) => current && current.filter((other) => other.id !== member.id));
    setAsking(null);
    showToast(t("{name} was removed.", { name: member.username }));
  }

  /** The owner, the master account or, once the owner's account is gone, any admin. */
  const canHandOver = isMaster || !members?.some((member) => member.owner && member.username !== username);

  return (
    <section className="page-content" aria-labelledby="members-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("WHO CAN DO WHAT")}</p>
          <PageTitle id="members-title">{t("Members")}</PageTitle>
          <p className="page-description">{t("Everyone with an account, and what they can see and change.")}</p>
        </div>
        {isAdmin && (
          <div className="heading-actions">
            <button
              className={`button ${isMaster ? "button-secondary" : "button-primary"}`}
              type="button"
              onClick={() => setInviting(true)}
            >
              <NavIcon name="link" />
              {t("Invite by link")}
            </button>
            {isMaster && (
              <button className="button button-primary" type="button" onClick={() => setAdding(true)}>
                <span aria-hidden="true">+</span> {t("Add member")}
              </button>
            )}
          </div>
        )}
      </div>
      {username !== null && !isAdmin ? (
        <div className="empty-state list-frame">
          <h2>{t("Only for admins")}</h2>
          <p>{t("Ask an admin to add people or change what they can do.")}</p>
        </div>
      ) : members === null ? (
        <Loading />
      ) : (
        <ul className="member-list list-frame">
          {members.map((member) => {
            const own = member.username === username;
            return (
              <li className="member" key={member.id} aria-label={member.username}>
                <div className="member-name">
                  <strong>{member.username}</strong>
                  {own && <span className="tag">{t("You")}</span>}
                  {member.owner && <span className="tag">{t("Owner")}</span>}
                  <small>
                    {member.last_login_at === null
                      ? t("Never signed in")
                      : t("Last signed in: {when}", { when: formatDateTime(member.last_login_at) })}
                  </small>
                  <PasswordNote expiresAt={member.temp_password_expires_at} />
                </div>
                <AccessFields
                  role={member.role}
                  receipts={member.receipts}
                  roleLocked={member.owner || own}
                  roleHint={
                    member.owner
                      ? t("The wedding's owner stays its admin")
                      : t("Only another admin can change your role.")
                  }
                  disabled={busy}
                  onChange={(change) => save(member, change)}
                />
                {!own && (
                  <div className="member-actions">
                    {isMaster && (
                      <button
                        className="action-button"
                        type="button"
                        onClick={() => setAsking({ about: "password", member })}
                      >
                        {t("Make a new password")}
                      </button>
                    )}
                    {canHandOver && !member.owner && (
                      <button
                        className="action-button"
                        type="button"
                        onClick={() => setAsking({ about: "owner", member })}
                      >
                        {t("Hand over the wedding")}
                      </button>
                    )}
                    {!member.owner && (
                      <button
                        className="action-button delete"
                        type="button"
                        onClick={() => setAsking({ about: "remove", member })}
                      >
                        {t("Remove from the wedding")}
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <OpenInvites
        invites={invites}
        onCancelled={(id) => {
          setInvites((current) => current.filter((invite) => invite.id !== id));
          showToast(t("The invitation was cancelled."));
        }}
      />
      {inviting && (
        <InviteDialog
          onMade={(invite) => setInvites((current) => [invite, ...current])}
          onClose={() => setInviting(false)}
        />
      )}
      {adding && <AddMemberDialog onAdded={added} onClose={() => setAdding(false)} />}
      {asking?.about === "password" && (
        <ConfirmDialog
          title={t("New password for {name}", { name: asking.member.username })}
          text={t(
            "The old password stops working, {name} is signed out everywhere and a linked Google account is unlinked.",
            { name: asking.member.username },
          )}
          action={t("Make a new password")}
          onConfirm={async () =>
            showPassword(await api<MemberPassword>(`/api/v1/members/${asking.member.id}/password`, { method: "POST" }))
          }
          onClose={() => setAsking(null)}
        />
      )}
      {asking?.about === "owner" && (
        <ConfirmDialog
          title={t("Hand the wedding over to {name}?", { name: asking.member.username })}
          text={
            isMaster && !members?.some((member) => member.owner && member.username === username)
              ? t("It becomes theirs with everything in it, and they become an admin. The owner before stays an admin.")
              : t(
                  "It becomes theirs with everything in it: only they can delete it or hand it over again. You stay an admin, and you can leave it from the Weddings page.",
                )
          }
          action={t("Hand over")}
          onConfirm={() => handOver(asking.member)}
          onClose={() => setAsking(null)}
        />
      )}
      {asking?.about === "remove" && (
        <ConfirmDialog
          title={t("Remove {name}?", { name: asking.member.username })}
          text={t(
            "They no longer see this wedding. Their account and what they changed in the plan stay. To come back, they need a new invitation.",
          )}
          action={t("Remove from the wedding")}
          danger
          onConfirm={() => remove(asking.member)}
          onClose={() => setAsking(null)}
        />
      )}
      {made && (
        <PasswordDialog username={made.member.username} password={made.password} onClose={() => setMade(null)} />
      )}
    </section>
  );
}
