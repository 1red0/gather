import { SignInAgain } from "@/features/accounts/ui/SignInAgain";
import { LostWedding } from "@/features/weddings/ui/LostWedding";

import type { KnownAccount } from "../hooks/useAccount";
import { InstalledApp } from "./InstalledApp";

/** What works behind every page of the signed-in planner. It shows something only when it has to. */
export const BehindThePages = ({ account: { username, wedding } }: { account: KnownAccount }) => (
  <>
    <InstalledApp />
    <LostWedding name={wedding?.name ?? null} />
    {username && <SignInAgain username={username} />}
  </>
);
