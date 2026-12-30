import { SignInAgain } from "@/features/accounts/ui/SignInAgain";

import type { KnownAccount } from "../hooks/useAccount";
import { InstalledApp } from "./InstalledApp";

/** What works behind every page of the signed-in planner. It shows something only when it has to. */
export const BehindThePages = ({ account: { username } }: { account: KnownAccount }) => (
  <>
    <InstalledApp />
    {username && <SignInAgain username={username} />}
  </>
);
