"use client";

import { DeleteAccount } from "@/features/accounts/ui/DeleteAccount";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { usePlanner } from "@/shared/ui/PlannerContext";

import type { SignInMethods } from "../../model/sign-in-methods";
import { ChangePassword } from "./ChangePassword";
import { ConfirmWithGoogle } from "./ConfirmWithGoogle";
import { Email } from "./Email";
import { GoogleAccount } from "./GoogleAccount";
import { InstallApp } from "./InstallApp";
import { Username } from "./Username";

/** Changing the password; someone without one shows Google it's them before choosing it. */
function PasswordRow({ methods, onSaved }: { methods: SignInMethods | null; onSaved: () => void }) {
  if (methods && !methods.has_password && !methods.confirmed)
    return <ConfirmWithGoogle available={methods.available} />;
  // Without an answer the page still offers what everyone has: a password to change.
  return <ChangePassword hasPassword={methods?.has_password ?? true} onSaved={onSaved} />;
}

/** What a signed-in person sets about their account. */
export function AccountRows() {
  const { username } = usePlanner();
  const { data: methods, setData: setMethods } = useLoaded<SignInMethods>("/api/auth/google/link");
  const change = (part: Partial<SignInMethods>) => setMethods((current) => current && { ...current, ...part });
  return (
    <>
      <InstallApp />
      {username !== null && <Username username={username} />}
      {methods && <Email email={methods.email} linked={methods.linked} onSaved={(email) => change({ email })} />}
      {methods && (methods.available || methods.linked) && (
        <GoogleAccount methods={methods} onUnlinked={() => change({ linked: false })} />
      )}
      <PasswordRow methods={methods} onSaved={() => change({ has_password: true })} />
      <DeleteAccount />
    </>
  );
}
