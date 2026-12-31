"use client";

import { useState } from "react";

import { api } from "@/shared/client/api";
import type { OwnAccount } from "@/shared/domain/own-account";
import { t } from "@/shared/i18n";
import { leaveFor } from "@/shared/client/leave";

import { useSettledWeddings } from "../hooks/useSettledWeddings";
import { ConfirmWithGoogleButton } from "./GoogleSignIn";
import { OwnWeddings } from "./OwnWeddings";
import { Loading } from "@/shared/ui/Loading";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { SettingsRow } from "@/shared/ui/SettingsRow";
import { SmallDialog } from "@/shared/ui/SmallDialog";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { useSaving } from "@/shared/hooks/useSaving";
import { DialogActions } from "@/shared/ui/DialogActions";
import { DialogField } from "@/shared/ui/DialogField";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";

/** The last of the account's settings: leaving the app for good. */
export function DeleteAccount() {
  const { isMaster, username } = usePlanner();
  const [asking, setAsking] = useState(false);
  if (username === null) return null;
  return (
    <SettingsRow
      id="delete-account"
      title={t("Delete your account")}
      hint={
        isMaster
          ? t(
              "The master account can't be deleted, because the app always needs one. Another account has to become the master one first.",
            )
          : t("Your account is deleted for good. You choose what happens to your weddings.")
      }
    >
      {!isMaster && (
        <button className="button button-secondary discard-button" type="button" onClick={() => setAsking(true)}>
          {t("Delete my account")}
        </button>
      )}
      {asking && <DeleteAccountDialog onClose={() => setAsking(false)} />}
    </SettingsRow>
  );
}

function ConfirmFirst() {
  return (
    <>
      <small className="field-hint">
        {t(
          "You have no password: you sign in with Google. First confirm with Google that it's you, then come back here.",
        )}
      </small>
      <ConfirmWithGoogleButton />
    </>
  );
}

function DeleteAccountDialog({ onClose }: { onClose: () => void }) {
  const { data: account, error: loadError, reload } = useLoaded<OwnAccount>("/api/auth/account");
  const settling = useSettledWeddings(account?.weddings);
  const [password, setPassword] = useState("");
  const { error, saving, submit } = useSaving(async () => {
    if (!account) return;
    if (account.has_password && !password) throw new Error(t("Type your password."));
    await api("/api/auth/account", {
      method: "DELETE",
      body: { ...(account.has_password && { current_password: password }), ...settling.settled },
    });
    await leaveFor("/login");
  });

  return (
    <SmallDialog
      title={t("Delete your account?")}
      isDirty={() => saving || password !== "" || settling.isDirty}
      onClose={onClose}
    >
      {(close) =>
        account === null ? (
          <Loading error={loadError} onRetry={reload} />
        ) : (
          <form className="member-form" method="post" noValidate onSubmit={submit}>
            <p className="page-description">
              {t(
                "You can no longer sign in, and you leave the weddings of others. What you changed there stays. This can't be undone.",
              )}
            </p>
            <OwnWeddings weddings={account.weddings} settling={settling} />
            {account.has_password && (
              <DialogField
                label={t("Current password")}
                name="delete_password"
                type="password"
                autoComplete="current-password"
                value={password}
                invalid={error !== null}
                onChange={setPassword}
              />
            )}
            {!account.has_password && !account.confirmed && <ConfirmFirst />}
            <ErrorMessage error={error} />
            <DialogActions
              action={t("Delete my account")}
              saving={saving}
              disabled={!settling.isReady || (!account.has_password && !account.confirmed)}
              danger
              onCancel={close}
            />
          </form>
        )
      }
    </SmallDialog>
  );
}
