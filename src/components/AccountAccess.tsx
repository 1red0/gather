"use client";

import { useEffect, useState } from "react";

import { api } from "@/lib/client/api";
import type { Account } from "@/lib/domain/accounts";
import type { Wedding } from "@/lib/domain/weddings";
import { t, tServer } from "@/lib/i18n";

import { Loading } from "./Loading";
import { SmallDialog } from "./SmallDialog";
import { useToast } from "./Toast";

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
  const [weddings, setWeddings] = useState<Wedding[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api<Wedding[]>("/api/v1/weddings")
      .then((loaded) => !cancelled && setWeddings(loaded))
      .catch((failure) => !cancelled && setError(tServer((failure as Error).message)));
    return () => {
      cancelled = true;
    };
  }, []);

  async function save(wedding: Wedding, role: string) {
    setBusy(true);
    setError(null);
    try {
      const path = `/api/v1/accounts/${account.id}/weddings/${wedding.id}`;
      onChanged(await api<Account>(path, role ? { method: "PUT", body: { role } } : { method: "DELETE" }));
      showToast(t("Permissions of {name} changed.", { name: account.username }));
    } catch (failure) {
      setError(tServer((failure as Error).message));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SmallDialog title={t("Access of {name}", { name: account.username })} onClose={onClose}>
      {(close) => (
        <div className="member-form">
          <p className="page-description">{t("Choose what they can do in each wedding. It is saved at once.")}</p>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          {weddings === null ? (
            !error && <Loading />
          ) : weddings.length === 0 ? (
            <p>{t("There are no weddings yet.")}</p>
          ) : (
            weddings.map((wedding) => {
              const given = account.weddings.find(({ id }) => id === wedding.id);
              return (
                <label className="form-field" key={wedding.id}>
                  <span>{wedding.name}</span>
                  <select
                    value={given?.role ?? ""}
                    disabled={busy || given?.owner}
                    onChange={(event) => save(wedding, event.target.value)}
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
            })
          )}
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
