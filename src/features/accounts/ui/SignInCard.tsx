import { BrandName, CardBrand } from "@/shared/ui/BrandName";
import type { SubmitEvent, ReactNode } from "react";

import { GoogleButton } from "./GoogleSignIn";
import { HomeLink } from "./HomeLink";
import { CardDecor, SignInDecor } from "@/shared/appearance/Look";
import { PrivacyLink } from "@/features/privacy/ui/PrivacyLink";
import { QuickSwitches } from "@/shared/appearance/QuickSwitches";
import { markWrongFields, unmarkField } from "@/shared/client/field-problems";
import { useHydrated } from "@/shared/hooks/useHydrated";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { t } from "@/shared/i18n";

/** The card of the pages outside the planner: sign in, sign up and choose a password. */
export function SignInCard({
  eyebrow,
  title,
  description,
  onSubmit,
  error,
  busy,
  action,
  busyAction,
  google = false,
  signedIn = false,
  footer,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  /** Once no field is wrong. */
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
  error: string | null;
  busy: boolean;
  /** The button's text, and what it says while `busy`; without them there is no button. */
  action?: string;
  busyAction?: string;
  /** Offers Google as well. */
  google?: boolean;
  /** Whoever is signed in is sent on from the home page, so the card has no way to it. */
  signedIn?: boolean;
  /** Below the buttons. */
  footer?: ReactNode;
  /** The fields. */
  children?: ReactNode;
}) {
  const hydrated = useHydrated();
  return (
    <main className="login-page">
      <SignInDecor />
      {/* Until the page's script runs, the browser would send the form by
          itself, putting the password in the address: the button waits, and
          method="post" keeps it out of the address even then. */}
      <form
        className="login-card"
        method="post"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!markWrongFields(event.currentTarget)) onSubmit(event);
        }}
        onInput={(event) => unmarkField(event.target as Element)}
      >
        <CardDecor />
        <QuickSwitches className="card-switches" />
        {signedIn ? (
          <CardBrand />
        ) : (
          <HomeLink className="brand login-brand">
            <BrandName />
          </HomeLink>
        )}
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="page-description">{description}</p>
        {children}
        <ErrorMessage error={error} />
        {action && (
          <button
            className="button button-primary login-submit"
            type="submit"
            disabled={busy || !hydrated}
            aria-busy={busy}
          >
            {busy ? busyAction : action}
          </button>
        )}
        {google && <GoogleButton />}
        {footer}
      </form>
      {!signedIn && (
        <p className="login-home">
          <HomeLink>{t("To the home page")}</HomeLink>
        </p>
      )}
      <PrivacyLink />
    </main>
  );
}
