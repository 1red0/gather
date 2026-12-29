"use client";

import { PasswordNote } from "@/features/weddings/ui/PasswordNote";
import { formatDateTime } from "@/shared/client/format";
import type { Account } from "@/shared/domain/accounts";
import { t } from "@/shared/i18n";
import { ActionsMenu, type MenuAction } from "@/shared/ui/ActionsMenu";

import type { AccountQuestion } from "./AccountQuestions";

const ROLE_NAME: Record<Account["weddings"][number]["role"], string> = {
  admin: "Admin",
  editor: "Editor",
  viewer: "Viewer",
};

/** Who it is, how they sign in, and how many weddings are theirs. */
function AccountFacts({ account, usualLimit }: { account: Account; usualLimit: number }) {
  const { username, master, email, google, last_login_at, weddings, wedding_limit } = account;
  return (
    <div className="account-name">
      <strong>{username}</strong>
      {master && <span className="tag">{t("Master account")}</span>}
      {account.blocked_at !== null && <span className="tag tag-blocked">{t("Blocked")}</span>}
      <small className="account-email">
        {email ?? t("No email")}
        {google && ` · ${t("Signs in with Google")}`}
      </small>
      <small>
        {last_login_at === null
          ? t("Never signed in")
          : t("Last signed in: {when}", { when: formatDateTime(last_login_at) })}
      </small>
      {!master && (
        <small>
          {t("Weddings of their own: {n} of {limit}", {
            n: weddings.filter(({ owner }) => owner).length,
            limit: wedding_limit ?? usualLimit,
          })}
        </small>
      )}
      <PasswordNote expiresAt={account.temp_password_expires_at} />
    </div>
  );
}

function AccountWeddings({ weddings, master }: Account) {
  if (!weddings.length)
    return <p className="account-weddings">{master ? t("Can open every wedding") : t("In no wedding")}</p>;
  return (
    <ul className="account-weddings" aria-label={t("Weddings")}>
      {weddings.map(({ id, name, owner, role }) => (
        <li key={id}>
          <span>{name}</span> <small>{owner ? t("Owner") : t(ROLE_NAME[role])}</small>
        </li>
      ))}
    </ul>
  );
}

/** What can be done to an account besides its email, each after a question; nothing to the master one. */
function accessActions(
  { master, blocked_at }: Account,
  onAsk: (about: AccountQuestion) => void,
  onUnblock: () => void,
): MenuAction[] {
  if (master) return [];
  const blocking: MenuAction[] =
    blocked_at === null
      ? [
          { label: t("Make a new password"), onClick: () => onAsk("password") },
          { label: t("Block the account"), onClick: () => onAsk("block") },
        ]
      : // A new password wouldn't let someone blocked in.
        [{ label: t("Unblock the account"), onClick: onUnblock }];
  return [
    { label: t("Access to weddings"), onClick: () => onAsk("access") },
    { label: t("Change the limit of weddings"), onClick: () => onAsk("limit") },
    ...blocking,
    { label: t("Delete the account"), danger: true, onClick: () => onAsk("delete") },
  ];
}

/** Changing the email; with Google linked it is the Google account's. */
const emailActions = ({ google, email }: Account, onAsk: (about: AccountQuestion) => void): MenuAction[] =>
  google ? [] : [{ label: email === null ? t("Add an email") : t("Change the email"), onClick: () => onAsk("email") }];

/** One account in the list of all of them. */
export function AccountItem({
  account,
  usualLimit,
  onAsk,
  onUnblock,
}: {
  account: Account;
  usualLimit: number;
  onAsk: (about: AccountQuestion) => void;
  onUnblock: () => void;
}) {
  const { username } = account;
  return (
    <li className="account" aria-label={username}>
      <span className="user-avatar" aria-hidden="true">
        {username.charAt(0).toUpperCase()}
      </span>
      <AccountFacts account={account} usualLimit={usualLimit} />
      <AccountWeddings {...account} />
      <ActionsMenu
        label={t("More for {name}", { name: username })}
        actions={[...emailActions(account, onAsk), ...accessActions(account, onAsk, onUnblock)]}
      />
    </li>
  );
}
