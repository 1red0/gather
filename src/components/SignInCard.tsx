import type { FormEvent, ReactNode } from "react";

import { QuickSwitches } from "./QuickSwitches";

/** The card of the pages outside the planner: sign in, sign up and choose a password. */
export function SignInCard({ eyebrow, title, description, onSubmit, children }: {
  eyebrow: string;
  title: string;
  description: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  children: ReactNode;
}) {
  return (
    <main className="login-page">
      {/* Until the page's script runs, the browser would send the form by
          itself, putting the password in the address: the button inside waits
          (useHydrated), and method="post" keeps it out of the address even then. */}
      <form className="login-card" method="post" onSubmit={onSubmit}>
        <QuickSwitches className="card-switches" />
        <div className="brand login-brand">
          <span className="brand-mark" aria-hidden="true">G</span>
          <span className="brand-name">gather<span>.</span></span>
        </div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="page-description">{description}</p>
        {children}
      </form>
    </main>
  );
}
