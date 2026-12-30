"use client";

import { formatDateTime } from "@/shared/client/format";
import type { Member, MemberChange } from "@/shared/domain/members";
import { t } from "@/shared/i18n";

import { AccessFields } from "./AccessFields";
import type { MemberQuestion } from "./MemberQuestions";
import { PasswordNote } from "./PasswordNote";

/** One member: who they are, what they may do, and what else an admin can do about them. */
export function MemberItem({
  member,
  own,
  busy,
  canHandOver,
  isMaster,
  onChange,
  onAsk,
}: {
  member: Member;
  /** The person looking at the page. */
  own: boolean;
  busy: boolean;
  canHandOver: boolean;
  isMaster: boolean;
  onChange: (change: MemberChange) => void;
  onAsk: (about: MemberQuestion["about"]) => void;
}) {
  return (
    <li className="member" aria-label={member.username}>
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
        budget={member.budget}
        roleLocked={member.owner || own}
        roleHint={
          member.owner ? t("The wedding's owner stays its admin") : t("Only another admin can change your role.")
        }
        disabled={busy}
        onChange={onChange}
      />
      {!own && <MemberActions owner={member.owner} canHandOver={canHandOver} isMaster={isMaster} onAsk={onAsk} />}
    </li>
  );
}

function MemberActions({
  owner,
  canHandOver,
  isMaster,
  onAsk,
}: {
  owner: boolean;
  canHandOver: boolean;
  isMaster: boolean;
  onAsk: (about: MemberQuestion["about"]) => void;
}) {
  return (
    <div className="member-actions">
      {isMaster && (
        <button className="action-button" type="button" onClick={() => onAsk("password")}>
          {t("Make a new password")}
        </button>
      )}
      {canHandOver && !owner && (
        <button className="action-button" type="button" onClick={() => onAsk("owner")}>
          {t("Hand over the wedding")}
        </button>
      )}
      {!owner && (
        <button className="action-button delete" type="button" onClick={() => onAsk("remove")}>
          {t("Remove from the wedding")}
        </button>
      )}
    </div>
  );
}
