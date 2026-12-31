"use client";

import { useState } from "react";

import type { Invite } from "@/shared/domain/invites";
import type { AddedMember, MemberPassword } from "@/shared/domain/members";
import { useErrorToast, useLoaded } from "@/shared/hooks/useLoaded";
import { useOnReturn } from "@/shared/hooks/useOnReturn";
import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";
import { Loading } from "@/shared/ui/Loading";
import { PageTitle } from "@/shared/ui/PageTitle";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { useToast } from "@/shared/ui/Toast";

import { useMembers } from "../hooks/useMembers";
import { AddMemberDialog } from "./AddMemberDialog";
import { InviteDialog, OpenInvites } from "./InviteDialogs";
import { MemberItem } from "./MemberItem";
import { MemberQuestionDialog, type MemberQuestion } from "./MemberQuestions";
import { PasswordDialog } from "./PasswordDialog";

function MembersHeading({ onInvite, onAdd }: { onInvite: () => void; onAdd: () => void }) {
  const { isAdmin, isMaster } = usePlanner();
  return (
    <div className="page-heading">
      <div>
        <p className="eyebrow">{t("WHO CAN DO WHAT")}</p>
        <PageTitle id="members-title">{t("Members")}</PageTitle>
        <p className="page-description">{t("Who works on this plan, and what each of them can see and change.")}</p>
      </div>
      {isAdmin && (
        <div className="heading-actions">
          <button
            className={`button ${isMaster ? "button-secondary" : "button-primary"}`}
            type="button"
            onClick={onInvite}
          >
            <NavIcon name="link" />
            {t("Invite by link")}
          </button>
          {isMaster && (
            <button className="button button-primary" type="button" onClick={onAdd}>
              <span aria-hidden="true">+</span> {t("Add member")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function OnlyForAdmins() {
  return (
    <div className="empty-state list-frame">
      <h2>{t("Only for admins")}</h2>
      <p>{t("Ask an admin to add people or change what they can do.")}</p>
    </div>
  );
}

/** Links that nobody used yet, and the dialog that makes one. */
function Invites({ inviting, onClose }: { inviting: boolean; onClose: () => void }) {
  const showToast = useToast();
  const { data, setData: setInvites, error, reload } = useLoaded<Invite[]>("/api/v1/invites");
  useErrorToast(error);
  useOnReturn(reload);
  return (
    <>
      <OpenInvites
        invites={data ?? []}
        onCancelled={(id) => {
          setInvites((current) => (current ?? []).filter((invite) => invite.id !== id));
          showToast(t("The invitation was cancelled."));
        }}
      />
      {inviting && (
        <InviteDialog onMade={(invite) => setInvites((current) => [invite, ...(current ?? [])])} onClose={onClose} />
      )}
    </>
  );
}

/** The members, each with what they may do; each choice is saved at once. */
function MemberList({
  loaded: { members, error, reload, busy, allow },
  onAsk,
}: {
  loaded: ReturnType<typeof useMembers>;
  onAsk: (question: MemberQuestion) => void;
}) {
  const { isMaster, username } = usePlanner();
  if (members === null) return <Loading error={error} onRetry={reload} />;
  /** The owner, the master account or, once the owner's account is gone, any admin. */
  const canHandOver = isMaster || !members.some((member) => member.owner && member.username !== username);
  return (
    <ul className="member-list list-frame">
      {members.map((member) => (
        <MemberItem
          key={member.id}
          member={member}
          own={member.username === username}
          busy={busy}
          canHandOver={canHandOver}
          isMaster={isMaster}
          onChange={(change) => void allow(member, change)}
          onAsk={(about) => onAsk({ about, member })}
        />
      ))}
    </ul>
  );
}

/** The dialog that is open. */
type Open =
  | { dialog: "add" | "invite" }
  | { dialog: "question"; question: MemberQuestion }
  | { dialog: "password"; made: MemberPassword };

/** Adding a member, a question about one, or the password that was just made. */
function MemberDialogs({
  open,
  setOpen,
  loaded: { members, put, newPassword, handOver, remove },
}: {
  open: Open | null;
  setOpen: (open: Open | null) => void;
  loaded: ReturnType<typeof useMembers>;
}) {
  const showToast = useToast();
  const { username } = usePlanner();
  const close = () => setOpen(null);

  /** Shows the password in place of the dialog that made it. */
  const showPassword = (made: MemberPassword) => setOpen({ dialog: "password", made });

  function added({ member, password }: AddedMember) {
    put(member);
    if (password !== null) return showPassword({ member, password });
    close();
    showToast(t("{name} was added.", { name: member.username }));
  }

  if (open?.dialog === "add") return <AddMemberDialog onAdded={added} onClose={close} />;
  if (open?.dialog === "password")
    return <PasswordDialog username={open.made.member.username} password={open.made.password} onClose={close} />;
  if (open?.dialog !== "question") return null;
  return (
    <MemberQuestionDialog
      question={open.question}
      own={members?.some((member) => member.owner && member.username === username) ?? false}
      onConfirm={{
        password: async (member) => showPassword(await newPassword(member)),
        owner: (member) => handOver(member).then(close),
        remove: (member) => remove(member).then(close),
      }}
      onClose={close}
    />
  );
}

/** Everyone with an account and what they may do. Only for admins. */
export function Members() {
  const { isAdmin, username } = usePlanner();
  const loaded = useMembers();
  const [open, setOpen] = useState<Open | null>(null);

  return (
    <section className="page-content" aria-labelledby="members-title">
      <MembersHeading onInvite={() => setOpen({ dialog: "invite" })} onAdd={() => setOpen({ dialog: "add" })} />
      {username !== null && !isAdmin ? (
        <OnlyForAdmins />
      ) : (
        <MemberList loaded={loaded} onAsk={(question) => setOpen({ dialog: "question", question })} />
      )}
      {isAdmin && <Invites inviting={open?.dialog === "invite"} onClose={() => setOpen(null)} />}
      <MemberDialogs open={open} setOpen={setOpen} loaded={loaded} />
    </section>
  );
}
