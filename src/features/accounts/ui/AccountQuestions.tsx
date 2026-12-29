"use client";

import type { Account, AccountPassword } from "@/shared/domain/accounts";
import { MAX_WEDDINGS_PER_ACCOUNT } from "@/shared/domain/wedding-limit";
import { t } from "@/shared/i18n";
import { NumberDialog } from "@/shared/ui/NumberDialog";
import { ConfirmDialog } from "@/shared/ui/SmallDialog";

import type { AccountActions } from "../hooks/useAccounts";
import { AccountAccessDialog } from "./AccountAccess";
import { EmailDialog } from "./EmailDialog";

/** What is asked before something is done to an account. */
export type AccountQuestion = "access" | "password" | "email" | "limit" | "block" | "delete";

interface QuestionProps {
  account: Account;
  actions: AccountActions;
  onClose: () => void;
}

function LimitQuestion({ account, actions, usualLimit, onClose }: QuestionProps & { usualLimit: number }) {
  return (
    <NumberDialog
      title={t("Weddings of {name}", { name: account.username })}
      label={t("Weddings of their own, at most")}
      hint={t(
        "Leave it empty for the usual limit, now {n}. Weddings shared with them don't count. With a lower limit they keep the ones they have.",
        { n: usualLimit },
      )}
      before={account.wedding_limit}
      max={MAX_WEDDINGS_PER_ACCOUNT}
      onSave={(limit) => actions.setLimit(account, limit).then(onClose)}
      onEmpty={() => actions.setLimit(account, null).then(onClose)}
      onClose={onClose}
    />
  );
}

function PasswordQuestion({
  account,
  actions,
  onPassword,
  onClose,
}: QuestionProps & { onPassword: (made: AccountPassword) => void }) {
  const { username: name } = account;
  return (
    <ConfirmDialog
      title={t("New password for {name}", { name })}
      text={t(
        "The old password stops working, {name} is signed out everywhere and a linked Google account is unlinked.",
        { name },
      )}
      action={t("Make a new password")}
      onConfirm={() => actions.newPassword(account).then(onPassword)}
      onClose={onClose}
    />
  );
}

function BlockQuestion({ account, actions, onClose }: QuestionProps) {
  return (
    <ConfirmDialog
      title={t("Block the account {name}?", { name: account.username })}
      text={t(
        "They are signed out everywhere and can't sign in, with Google either, until you unblock them. Invitation links they made and nobody used stop working. Their weddings stay as they are, and the other members can still open them.",
      )}
      action={t("Block the account")}
      onConfirm={() => actions.block(account).then(onClose)}
      onClose={onClose}
    />
  );
}

function DeleteQuestion({ account, actions, onClose }: QuestionProps) {
  return (
    <ConfirmDialog
      title={t("Delete the account {name}?", { name: account.username })}
      text={t(
        "They can no longer sign in and leave every wedding they are in. The weddings stay, also those they own, with what they changed. This can't be undone.",
      )}
      action={t("Delete the account")}
      danger
      onConfirm={() => actions.remove(account).then(onClose)}
      onClose={onClose}
    />
  );
}

/** The dialog for what was asked about an account; it closes once that is done. */
export function AccountQuestionDialog({
  about,
  usualLimit,
  onPassword,
  ...question
}: QuestionProps & {
  about: AccountQuestion;
  usualLimit: number;
  /** Shows the password that was made, in place of this dialog. */
  onPassword: (made: AccountPassword) => void;
}) {
  const { account, actions, onClose } = question;
  switch (about) {
    case "access":
      return <AccountAccessDialog account={account} onChanged={actions.put} onClose={onClose} />;
    case "email":
      return (
        <EmailDialog
          account={account}
          onSave={(email) => actions.setEmail(account, email).then(onClose)}
          onClose={onClose}
        />
      );
    case "limit":
      return <LimitQuestion {...question} usualLimit={usualLimit} />;
    case "password":
      return <PasswordQuestion {...question} onPassword={onPassword} />;
    case "block":
      return <BlockQuestion {...question} />;
    case "delete":
      return <DeleteQuestion {...question} />;
  }
}
