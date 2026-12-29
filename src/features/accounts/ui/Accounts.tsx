"use client";

import { useState } from "react";

import { PasswordDialog } from "@/features/weddings/ui/PasswordDialog";
import type { Account, AccountPassword } from "@/shared/domain/accounts";
import { t } from "@/shared/i18n";
import { Loading } from "@/shared/ui/Loading";
import { PageTitle } from "@/shared/ui/PageTitle";
import { usePlanner } from "@/shared/ui/PlannerContext";

import { useAccounts, useUsualLimit } from "../hooks/useAccounts";
import { AccountList } from "./AccountList";
import { AccountQuestionDialog, type AccountQuestion } from "./AccountQuestions";
import { NewAccountDialog } from "./NewAccountDialog";
import { UsualLimit } from "./UsualLimit";

/** The dialog that is open. */
type Open =
  | { dialog: "add" }
  | { dialog: "question"; about: AccountQuestion; account: Account }
  | { dialog: "password"; made: AccountPassword };

function AccountsHeading({ onAdd }: { onAdd?: (() => void) | undefined }) {
  return (
    <div className="page-heading">
      <div>
        <p className="eyebrow">{t("MASTER ACCOUNT")}</p>
        <PageTitle id="accounts-title">{t("All accounts")}</PageTitle>
        <p className="page-description">{t("Everyone who can sign in, and the weddings they can open.")}</p>
      </div>
      <div className="heading-actions">
        {onAdd && (
          <button className="button button-primary" type="button" onClick={onAdd}>
            <span aria-hidden="true">+</span> {t("New account")}
          </button>
        )}
      </div>
    </div>
  );
}

function OnlyForMaster() {
  return (
    <div className="empty-state list-frame">
      <h2>{t("Only for the master account")}</h2>
      <p>{t("The people in your own wedding are on the Members page.")}</p>
    </div>
  );
}

/** The dialog that is open, if any. */
function AccountDialogs({
  open,
  setOpen,
  loaded: { accounts, ...actions },
  usualLimit,
}: {
  open: Open | null;
  setOpen: (open: Open | null) => void;
  loaded: ReturnType<typeof useAccounts>;
  usualLimit: number | null;
}) {
  const close = () => setOpen(null);
  /** Shows the password in place of the dialog that made it. */
  const showPassword = (made: AccountPassword) => setOpen({ dialog: "password", made });

  if (open?.dialog === "add")
    return <NewAccountDialog onMake={(username) => actions.make(username).then(showPassword)} onClose={close} />;
  if (open?.dialog === "password")
    return <PasswordDialog username={open.made.account.username} password={open.made.password} onClose={close} />;
  if (!open || usualLimit === null) return null;
  return (
    <AccountQuestionDialog
      about={open.about}
      // As it is now: its access changes while the dialog is open.
      account={accounts?.find(({ id }) => id === open.account.id) ?? open.account}
      actions={actions}
      usualLimit={usualLimit}
      onPassword={showPassword}
      onClose={close}
    />
  );
}

function AllAccounts() {
  const { isMaster } = usePlanner();
  const loaded = useAccounts();
  const { accounts, error, reload, unblock } = loaded;
  const usual = useUsualLimit();
  const [open, setOpen] = useState<Open | null>(null);

  return (
    <>
      <AccountsHeading onAdd={isMaster ? () => setOpen({ dialog: "add" }) : undefined} />
      {accounts === null || usual.limit === null ? (
        <Loading error={error ?? usual.error} onRetry={error ? reload : usual.reload} />
      ) : (
        <>
          <UsualLimit limit={usual.limit} onSave={usual.save} />
          <AccountList
            accounts={accounts}
            usualLimit={usual.limit}
            onAsk={(about, account) => setOpen({ dialog: "question", about, account })}
            onUnblock={(account) => void unblock(account)}
          />
        </>
      )}
      <AccountDialogs open={open} setOpen={setOpen} loaded={loaded} usualLimit={usual.limit} />
    </>
  );
}

/** Every account on the server and the weddings it is in. Only for the master account. */
export function Accounts() {
  const { isMaster, username } = usePlanner();
  return (
    <section className="page-content" aria-labelledby="accounts-title">
      {username !== null && !isMaster ? (
        <>
          <AccountsHeading />
          <OnlyForMaster />
        </>
      ) : (
        <AllAccounts />
      )}
    </section>
  );
}
