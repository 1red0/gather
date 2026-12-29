"use client";

import { api } from "@/shared/client/api";
import type { Account } from "@/shared/domain/accounts";
import type { Wedding } from "@/shared/domain/weddings";
import { t } from "@/shared/i18n";

import { Loading } from "@/shared/ui/Loading";
import { SmallDialog } from "@/shared/ui/SmallDialog";
import { useToast } from "@/shared/ui/Toast";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { useAction } from "@/shared/hooks/useAction";
import { useLoaded } from "@/shared/hooks/useLoaded";

/** What the account may do in one wedding. */
function WeddingAccess({
  wedding,
  given,
  busy,
  onChange,
}: {
  wedding: Wedding;
  given: Account["weddings"][number] | undefined;
  busy: boolean;
  onChange: (role: string) => void;
}) {
  return (
    <label className="form-field">
      <span>{wedding.name}</span>
      <select
        value={given?.role ?? ""}
        disabled={busy || given?.owner}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{t("No access")}</option>
        <option value="viewer">{t("Viewer")}</option>
        <option value="editor">{t("Editor")}</option>
        <option value="admin">{t("Admin")}</option>
      </select>
      {given?.owner ? (
        <small className="field-hint">{t("The wedding's owner stays its admin")}</small>
      ) : (
        wedding.owner && <small className="field-hint">{t("Owner: {name}", { name: wedding.owner })}</small>
      )}
    </label>
  );
}

/** Every wedding and what an account may do in it; each choice is saved at once. For the master account. */
export function AccountAccessDialog({
  account,
  onChanged,
  onClose,
}: {
  account: Account;
  onChanged: (account: Account) => void;
  onClose: () => void;
}) {
  const showToast = useToast();
  const { data: weddings, error: loadError, reload } = useLoaded<Wedding[]>("/api/v1/weddings");
  const { busy, error, run } = useAction();

  const save = (wedding: Wedding, role: string) =>
    run(async () => {
      const path = `/api/v1/accounts/${account.id}/weddings/${wedding.id}`;
      onChanged(await api<Account>(path, role ? { method: "PUT", body: { role } } : { method: "DELETE" }));
      showToast(t("Permissions of {name} changed.", { name: account.username }));
    });

  return (
    <SmallDialog title={t("Access of {name}", { name: account.username })} onClose={onClose}>
      {(close) => (
        <div className="member-form">
          <p className="page-description">{t("Choose what they can do in each wedding. It is saved at once.")}</p>
          <ErrorMessage error={error} />
          {weddings === null && <Loading error={loadError} onRetry={reload} />}
          {weddings?.length === 0 && <p>{t("There are no weddings yet.")}</p>}
          {weddings?.map((wedding) => (
            <WeddingAccess
              key={wedding.id}
              wedding={wedding}
              given={account.weddings.find(({ id }) => id === wedding.id)}
              busy={busy}
              onChange={(role) => void save(wedding, role)}
            />
          ))}
          <small className="field-hint">{t("Receipts are allowed on the wedding's Members page.")}</small>
          <div className="link-dialog-actions">
            <button className="button button-primary" type="button" onClick={close}>
              {t("Done")}
            </button>
          </div>
        </div>
      )}
    </SmallDialog>
  );
}
