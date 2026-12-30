import { DemoExit } from "@/features/demo/ui/DemoNotice";
import { QuickSwitches } from "@/shared/appearance/QuickSwitches";
import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";
import { usePlanner } from "@/shared/ui/PlannerContext";

import type { KnownAccount } from "../hooks/useAccount";
import { useInSight } from "../hooks/useInSight";
import { type Menu, type NavItem, shownGroups } from "../model/navigation";
import { Brand } from "./Brand";
import { CurrencySwitch } from "./CurrencySwitch";
import { NavLink } from "./NavLink";
import { SidebarUser } from "./SidebarUser";
import { WeddingLink } from "./WeddingLink";

/** The menu beside every page; on phones it slides in. */
export function Sidebar({
  menu: { groups, weddings, accounts },
  current,
  account,
}: {
  menu: Menu;
  current: NavItem | undefined;
  account: KnownAccount;
}) {
  const { demo, seesBudget } = usePlanner();
  // Who is signed in decides which links there are.
  const links = useInSight<HTMLElement>(current?.href, account.username);
  return (
    <aside className="sidebar" aria-label={t("Main navigation")}>
      <Brand />
      <WeddingLink item={weddings} active={current === weddings} account={account} />
      {account.isMaster && (
        <NavLink className="wedding-link accounts-link" href={accounts.href} active={current === accounts}>
          <NavIcon name={accounts.icon} />
          <span>{accounts.label}</span>
        </NavLink>
      )}
      <nav className="primary-nav" ref={links}>
        {shownGroups(groups, account).map(({ title, items }) => (
          <div className="nav-group" key={title}>
            <p className="nav-group-title">{title}</p>
            {items.map((item) => (
              <NavLink key={item.href} href={item.href} active={item === current}>
                <NavIcon name={item.icon} /> {item.label}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <QuickSwitches className="sidebar-switches">{seesBudget && <CurrencySwitch />}</QuickSwitches>
      {demo ? <DemoExit /> : <SidebarUser account={account} />}
    </aside>
  );
}
