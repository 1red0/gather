import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";

import type { KnownAccount } from "../hooks/useAccount";
import { Brand } from "./Brand";

/** The bar on top of a phone: the menu's button and where one is. */
export function MobileBar({
  title,
  account: { wedding, severalWeddings },
  menuOpen,
  onOpenMenu,
}: {
  title: string | undefined;
  account: KnownAccount;
  menuOpen: boolean;
  onOpenMenu: () => void;
}) {
  return (
    <header className="mobile-bar">
      <button
        className="menu-button"
        type="button"
        aria-label={t("Open menu")}
        aria-expanded={menuOpen}
        onClick={onOpenMenu}
      >
        <NavIcon name="menu" />
      </button>
      <Brand />
      <span className="mobile-title">
        {title}
        {wedding && severalWeddings && <small>{wedding.name}</small>}
      </span>
    </header>
  );
}
