"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { DemoNotice } from "@/features/demo/ui/DemoNotice";
import { CancelledNotice } from "@/features/weddings/ui/CancelledNotice";
import { MenuDecor, PageDecor } from "@/shared/appearance/Look";
import { loadAppearance } from "@/shared/appearance/wedding-appearance";
import { t } from "@/shared/i18n";

import { IconLibrary } from "@/shared/ui/icons/IconLibrary";
import { PageIconContext } from "@/shared/ui/PageTitle";
import { PlannerProvider } from "@/shared/ui/PlannerContext";
import { DEMO } from "@/shared/ui/PlannerLink";
import { ToastProvider } from "@/shared/ui/Toast";

import { useAccount } from "../hooks/useAccount";
import { useMenuOpen } from "../hooks/useMenuOpen";
import { useTab } from "../hooks/useTab";
import { buildMenu, currentItem, shownItems } from "../model/navigation";
import { BehindThePages } from "./BehindThePages";
import { MobileBar } from "./MobileBar";
import { Sidebar } from "./Sidebar";
import { TabBar } from "./TabBar";
import { ViewOnlyNote } from "./ViewOnlyNote";

const shellClass = (menuOpen: boolean, demo: boolean) =>
  ["app-shell", menuOpen && "menu-open", demo && "is-demo"].filter(Boolean).join(" ");

/** The frame around the planner's pages. The demo is the same planner, for a visitor without an account. */
export function PlannerShell({ demo = false, children }: { demo?: boolean; children: ReactNode }) {
  const address = usePathname();
  const pathname = demo ? address.slice(DEMO.length) : address;
  const router = useRouter();
  const [menu] = useState(buildMenu);
  const current = currentItem(menu, pathname);
  const { account, reload } = useAccount();
  const [menuOpen, setMenuOpen] = useMenuOpen(pathname);
  const openMenu = () => setMenuOpen(true);

  // Without a wedding, the pages about one have nothing to show.
  const lost = account.noWedding && !current?.anyWedding;
  useEffect(() => {
    if (lost) router.replace("/weddings");
  }, [lost, router]);

  // This browser shows the colours and the look it saw last; get the wedding's current ones.
  // The demo's are the browser's own, and asking could put back what was just changed on the home page.
  useEffect(() => {
    if (!demo) loadAppearance().catch(() => undefined);
  }, [demo]);

  useTab(current, account);

  return (
    <PlannerProvider {...account} demo={demo} reloadAccount={reload}>
      <ToastProvider>
        <IconLibrary />
        {!demo && <BehindThePages account={account} />}
        <div className={shellClass(menuOpen, demo)}>
          <a className="skip-link" href="#main-content">
            {t("Skip to content")}
          </a>
          <MobileBar title={current?.label} account={account} menuOpen={menuOpen} onOpenMenu={openMenu} />
          <div className="nav-backdrop" aria-hidden="true" onClick={() => setMenuOpen(false)} />
          <Sidebar menu={menu} current={current} account={account} />
          <MenuDecor />

          {/* The key replays the short fade-in on every page change. */}
          <main className="main-content" id="main-content" tabIndex={-1} key={pathname}>
            <PageDecor />
            {demo && <DemoNotice />}
            <ViewOnlyNote account={account} />
            <CancelledNotice cancelledAt={account.cancelledAt} />
            <PageIconContext value={current?.icon}>{children}</PageIconContext>
          </main>
          {!account.noWedding && (
            <TabBar tabs={shownItems(menu.tabs, account)} current={current} menuOpen={menuOpen} onOpenMenu={openMenu} />
          )}
        </div>
      </ToastProvider>
    </PlannerProvider>
  );
}
