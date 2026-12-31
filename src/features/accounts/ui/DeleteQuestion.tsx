"use client";

import { useState } from "react";

import type { Account } from "@/shared/domain/accounts";
import { useSaving } from "@/shared/hooks/useSaving";
import { t } from "@/shared/i18n";
import { DialogActions } from "@/shared/ui/DialogActions";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { SmallDialog } from "@/shared/ui/SmallDialog";

import type { AccountActions } from "../hooks/useAccounts";
import type { LeftWedding } from "../model/left-without-admin";

/** Who takes over a wedding that would have nobody to manage it. */
function NextAdmin({
  wedding: { name, others },
  chosen,
  onChoose,
}: {
  wedding: LeftWedding;
  chosen: number | undefined;
  onChoose: (id: number) => void;
}) {
  return (
    <label className="form-field">
      <span>{t("Who takes over {name}", { name })}</span>
      <select value={chosen ?? ""} onChange={({ target }) => onChoose(Number(target.value))}>
        <option value="" disabled>
          {t("Choose a member")}
        </option>
        {others.map(({ id, username }) => (
          <option key={id} value={id}>
            {username}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Before the master account deletes someone's account: the weddings that would have no admin go to somebody first. */
export function DeleteQuestion({
  account,
  actions,
  onClose,
}: {
  account: Account;
  actions: AccountActions;
  onClose: () => void;
}) {
  const left = actions.leftWithout(account);
  const [chosen, setChosen] = useState<Record<number, number>>({});
  const { error, saving, submit } = useSaving(async () => {
    await actions.remove(
      account,
      left.flatMap(({ id }) => (chosen[id] === undefined ? [] : [{ id, user_id: chosen[id] }])),
    );
    onClose();
  });
  return (
    <SmallDialog title={t("Delete the account {name}?", { name: account.username })} onClose={onClose}>
      {(close) => (
        <form className="member-form" noValidate onSubmit={submit}>
          <p className="page-description">
            {t(
              "They can no longer sign in and leave every wedding they are in. The weddings stay, also those they own, with what they changed. This can't be undone.",
            )}
          </p>
          {left.length > 0 && (
            <p className="inline-notice">
              {t("Without them nobody could manage these weddings. Whoever you choose becomes an admin.")}
            </p>
          )}
          {left.map((wedding) => (
            <NextAdmin
              key={wedding.id}
              wedding={wedding}
              chosen={chosen[wedding.id]}
              onChoose={(id) => setChosen((current) => ({ ...current, [wedding.id]: id }))}
            />
          ))}
          <ErrorMessage error={error} />
          <DialogActions
            action={t("Delete the account")}
            saving={saving}
            disabled={left.some(({ id }) => chosen[id] === undefined)}
            danger
            onCancel={close}
          />
        </form>
      )}
    </SmallDialog>
  );
}
