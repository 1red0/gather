import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";

import type { NavItem } from "../model/navigation";
import { NavLink } from "./NavLink";

/** Phones: the pages used most, a thumb away; "More" opens the full menu. */
export function TabBar({
  tabs,
  current,
  menuOpen,
  onOpenMenu,
}: {
  tabs: NavItem[];
  current: NavItem | undefined;
  menuOpen: boolean;
  onOpenMenu: () => void;
}) {
  return (
    <nav className="tab-bar" aria-label={t("Quick links")}>
      {tabs.map(({ href, icon, label }) => (
        <NavLink key={href} href={href} active={href === current?.href}>
          <NavIcon name={icon} />
          <span>{label}</span>
        </NavLink>
      ))}
      <button type="button" className={menuOpen ? "active" : undefined} aria-expanded={menuOpen} onClick={onOpenMenu}>
        <NavIcon name="menu" />
        <span>{t("More")}</span>
      </button>
    </nav>
  );
}
