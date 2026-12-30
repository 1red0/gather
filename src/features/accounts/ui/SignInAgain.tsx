"use client";

import { useState } from "react";

import { useSaving } from "@/shared/hooks/useSaving";
import { t } from "@/shared/i18n";
import { DialogActions } from "@/shared/ui/DialogActions";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { PasswordField } from "@/shared/ui/PasswordField";
import { SmallDialog } from "@/shared/ui/SmallDialog";

import { useSignInAgain } from "../hooks/useSignInAgain";

/** Asks for the password when the session ends under an open page, so that nothing on it is lost. */
export function SignInAgain({ username }: { username: string }) {
  const { isAsking, signIn, stop } = useSignInAgain(username);
  if (!isAsking) return null;
  return <SignInAgainDialog username={username} onSignIn={signIn} onClose={stop} />;
}

function SignInAgainDialog({
  username,
  onSignIn,
  onClose,
}: {
  username: string;
  onSignIn: (password: string) => Promise<void>;
  onClose: () => void;
}) {
  const [password, setPassword] = useState("");
  const { error, saving, submit } = useSaving(() => onSignIn(password));
  return (
    <SmallDialog title={t("You have been signed out")} isDirty={() => saving || password !== ""} onClose={onClose}>
      {(close) => (
        <form className="member-form" method="post" onSubmit={submit}>
          <p className="page-description">
            {t("Your session has ended. Everything on this page is still here: sign in and go on from where you were.")}
          </p>
          {/* For password managers: whose password this is. */}
          <input name="username" autoComplete="username" value={username} readOnly hidden />
          <PasswordField
            name="password"
            label={t("Password for {name}", { name: username })}
            autoComplete="current-password"
            value={password}
            required
            onChange={(event) => setPassword(event.target.value)}
          />
          <p className="page-description">
            {t("Do you sign in with Google?")}{" "}
            <a className="link-button" href="/login" target="_blank" rel="noreferrer">
              {t("Sign in on a new tab")}
            </a>
            {t(", then come back here.")}
          </p>
          <ErrorMessage error={error} />
          <DialogActions action={t("Sign in")} saving={saving} onCancel={close} />
        </form>
      )}
    </SmallDialog>
  );
}
