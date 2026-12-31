"use client";

import { useRouter } from "next/navigation";

import { api } from "@/shared/client/api";
import { signingOut } from "@/shared/client/session-end";
import { t } from "@/shared/i18n";

import type { KnownAccount } from "../hooks/useAccount";

/** What someone's account is, when it isn't one that may change the wedding. */
function roleName({ isMaster, readOnly, noWedding }: KnownAccount): string | null {
  if (isMaster) return t("Master");
  return readOnly && !noWedding ? t("View only") : null;
}

/** Who is signed in, and the way out. */
export function SidebarUser({ account }: { account: KnownAccount }) {
  const router = useRouter();
  const { username } = account;
  const role = roleName(account);

  async function signOut() {
    const stillSignedIn = signingOut();
    try {
      await api("/api/auth/logout", { method: "POST", redirectOn401: false });
    } catch (error) {
      stillSignedIn();
      throw error;
    } finally {
      router.replace("/login");
    }
  }

  return (
    <div className="sidebar-user">
      <span className="user-avatar" aria-hidden="true">
        {username?.charAt(0).toUpperCase() ?? "·"}
      </span>
      <span className="user-name">
        {username ?? "…"}
        {role && <small className="user-role">{role}</small>}
      </span>
      <button className="sign-out" type="button" onClick={signOut}>
        {t("Sign out")}
      </button>
    </div>
  );
}
