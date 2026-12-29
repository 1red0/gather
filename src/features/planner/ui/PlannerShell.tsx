"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { api, showsWedding } from "@/shared/client/api";
import { resource } from "@/features/records/model/resources";
import { type ResourceKey } from "@/features/records/model/resource-config";
import { loadAppearance } from "@/shared/appearance/wedding-appearance";
import type { ReceiptAccess, UserRole } from "@/shared/domain/enums";
import { t } from "@/shared/i18n";

import { CurrencySwitch } from "./CurrencySwitch";
import { DemoExit, DemoNotice } from "@/features/demo/ui/DemoNotice";
import { IconLibrary, NavIcon } from "@/shared/ui/Icons";
import { InstalledApp } from "./InstalledApp";
import { QuickSwitches } from "@/shared/appearance/QuickSwitches";
import { MenuDecor, PageDecor } from "@/shared/appearance/Look";
import { PageIconContext } from "@/shared/ui/PageTitle";
import { PlannerProvider } from "@/shared/ui/PlannerContext";
import { DEMO, PlannerLink } from "@/shared/ui/PlannerLink";
import { ToastProvider } from "@/shared/ui/Toast";
import { useLoaded } from "@/shared/hooks/useLoaded";

interface NavItem {
  href: string;
  label: string;
  icon: string;
  /** Only shown to admins. */
  adminsOnly?: boolean;
  /** Works without a wedding too. */
  anyWedding?: boolean;
}

const resourceItem = (key: ResourceKey): NavItem => ({
  href: `/${key}`,
  label: resource(key).navLabel,
  icon: resource(key).icon,
});

/** The menu, in the current language. */
const buildNavigation = (): Array<{ title: string; items: NavItem[] }> => [
  {
    title: t("Overview"),
    items: [
      { href: "/dashboard", label: t("Dashboard"), icon: "dashboard" },
      { href: "/event", label: t("The event"), icon: "event" },
      { href: "/calendar", label: t("Calendar"), icon: "calendar" },
      resourceItem("tasks"),
      { href: "/expenses", label: t("Budget"), icon: "expenses" },
    ],
  },
  {
    title: t("People"),
    items: [resourceItem("guests"), { href: "/seating", label: t("Tables & seating"), icon: "seating" }],
  },
  {
    title: t("Vendors"),
    items: (["venues", "attires", "decorations", "entertainments", "photo-videos", "other-expenses"] as const).map(
      resourceItem,
    ),
  },
  {
    title: t("Records"),
    items: [{ href: "/history", label: t("History"), icon: "history" }],
  },
  {
    title: t("Account"),
    items: [
      { href: "/members", label: t("Members"), icon: "members", adminsOnly: true },
      { href: "/settings", label: t("Settings"), icon: "settings", anyWedding: true },
    ],
  },
];

/** Its link is the open wedding's name, above the menu. */
const buildWeddings = (): NavItem => ({ href: "/weddings", label: t("Weddings"), icon: "rings", anyWedding: true });

/** The master account's; above the menu too, as it is about no wedding in particular. */
const buildAccounts = (): NavItem => ({
  href: "/accounts",
  label: t("All accounts"),
  icon: "accounts",
  anyWedding: true,
});

/** The bottom bar on phones: short labels for the pages used most. */
const buildTabs = (): NavItem[] => [
  { href: "/dashboard", label: t("Dashboard"), icon: "dashboard" },
  { href: "/guests", label: resource("guests").navLabel, icon: resource("guests").icon },
  { href: "/seating", label: t("Tables"), icon: "seating" },
  { href: "/expenses", label: t("Budget"), icon: "expenses" },
];

interface Account {
  username: string;
  /** Null until they add one. */
  email: string | null;
  role: UserRole;
  receipts: ReceiptAccess;
  /** The master account. */
  master?: true;
  /** The open one; null when they are in none. */
  wedding: { id: number; name: string } | null;
  /** How many they can open. */
  weddings: number;
}

/** Who is signed in; from then on the server refuses this page any wedding but theirs. */
async function loadAccount() {
  const account = await api<Account>("/api/auth/me");
  if (account.wedding) showsWedding(account.wedding.id);
  return account;
}

/** The frame around the planner's pages. The demo is the same planner, for a visitor without an account. */
export function PlannerShell({ demo = false, children }: { demo?: boolean; children: ReactNode }) {
  const address = usePathname();
  const pathname = demo ? address.slice(DEMO.length) : address;
  const router = useRouter();
  const [navigation] = useState(buildNavigation);
  const [tabs] = useState(buildTabs);
  const [weddings] = useState(buildWeddings);
  const [accounts] = useState(buildAccounts);
  const current = [weddings, accounts, ...navigation.flatMap((group) => group.items)].find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
  // Without an answer a 401 already went to the login page.
  const { data: user, reload: reloadAccount } = useLoaded(loadAccount);
  const username = user?.username ?? null;
  const readOnly = user?.role === "viewer";
  const isAdmin = user?.role === "admin";
  const isMaster = Boolean(user?.master);
  const wedding = user?.wedding ?? null;
  // Someone who left (or deleted) their only wedding: just their account, and making a new one.
  const noWedding = user !== null && !wedding;
  const [menuOpen, setMenuOpen] = useState(false);
  // Close the phone menu whenever the page changes.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMenuOpen(false);
  }

  const lost = noWedding && !current?.anyWedding;
  useEffect(() => {
    if (lost) router.replace("/weddings");
  }, [lost, router]);

  // This browser shows the colours and the look it saw last; get the wedding's current ones.
  // The demo's are the browser's own, and asking could put back what was just changed on the home page.
  useEffect(() => {
    if (!demo) loadAppearance().catch(() => {});
  }, [demo]);

  // Tab title in the current language.
  useEffect(() => {
    if (current) document.title = `${current.label} | Gather`;
  }, [current]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  async function signOut() {
    try {
      await api("/api/auth/logout", { method: "POST", redirectOn401: false });
    } finally {
      router.replace("/login");
    }
  }

  const shownNavigation = navigation
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => (!item.adminsOnly || isAdmin) && (!noWedding || item.anyWedding)),
    }))
    .filter((group) => group.items.length);

  return (
    <PlannerProvider
      canEdit={user !== null && !readOnly}
      isAdmin={isAdmin}
      isMaster={isMaster}
      receipts={user?.receipts ?? "none"}
      username={username}
      email={user?.email}
      wedding={wedding}
      demo={demo}
      reloadAccount={reloadAccount}
    >
      <ToastProvider>
        <IconLibrary />
        {!demo && <InstalledApp />}
        <div className={`app-shell${menuOpen ? " menu-open" : ""}${demo ? " is-demo" : ""}`}>
          <a className="skip-link" href="#main-content">
            {t("Skip to content")}
          </a>
          <header className="mobile-bar">
            <button
              className="menu-button"
              type="button"
              aria-label={t("Open menu")}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
            >
              <NavIcon name="menu" />
            </button>
            <PlannerLink className="brand" href="/dashboard" aria-label={t("Gather home")}>
              <span className="brand-mark" aria-hidden="true">
                G
              </span>
              <span className="brand-name">
                gather<span>.</span>
              </span>
            </PlannerLink>
            <span className="mobile-title">
              {current?.label}
              {wedding && user!.weddings > 1 && <small>{wedding.name}</small>}
            </span>
          </header>
          <div className="nav-backdrop" aria-hidden="true" onClick={() => setMenuOpen(false)} />

          <aside className="sidebar" aria-label={t("Main navigation")}>
            <PlannerLink className="brand" href="/dashboard" aria-label={t("Gather home")}>
              <span className="brand-mark" aria-hidden="true">
                G
              </span>
              <span className="brand-name">
                gather<span>.</span>
              </span>
            </PlannerLink>
            {demo ? (
              <p className="wedding-link">
                <NavIcon name="rings" />
                <span>{wedding?.name ?? "…"}</span>
              </p>
            ) : (
              <PlannerLink
                className={`wedding-link${current === weddings ? " active" : ""}`}
                href={weddings.href}
                aria-current={current === weddings ? "page" : undefined}
                aria-label={wedding ? t("Weddings, now open: {name}", { name: wedding.name }) : t("Weddings")}
              >
                <NavIcon name="rings" />
                <span>{wedding?.name ?? (noWedding ? t("Weddings") : "…")}</span>
                <NavIcon name="switch" />
              </PlannerLink>
            )}
            {isMaster && (
              <PlannerLink
                className={`wedding-link accounts-link${current === accounts ? " active" : ""}`}
                href={accounts.href}
                aria-current={current === accounts ? "page" : undefined}
              >
                <NavIcon name={accounts.icon} />
                <span>{accounts.label}</span>
              </PlannerLink>
            )}
            <nav className="primary-nav">
              {shownNavigation.map((group) => (
                <div className="nav-group" key={group.title}>
                  <p className="nav-group-title">{group.title}</p>
                  {group.items.map((item) => {
                    const active = item === current;
                    return (
                      <PlannerLink
                        key={item.href}
                        href={item.href}
                        className={active ? "active" : undefined}
                        aria-current={active ? "page" : undefined}
                      >
                        <NavIcon name={item.icon} /> {item.label}
                      </PlannerLink>
                    );
                  })}
                </div>
              ))}
            </nav>
            <QuickSwitches className="sidebar-switches">
              <CurrencySwitch />
            </QuickSwitches>
            {demo ? (
              <DemoExit />
            ) : (
              <div className="sidebar-user">
                <span className="user-avatar" aria-hidden="true">
                  {username?.[0]?.toUpperCase() ?? "·"}
                </span>
                <span className="user-name">
                  {username ?? "…"}
                  {isMaster ? (
                    <small className="user-role">{t("Master")}</small>
                  ) : (
                    readOnly && !noWedding && <small className="user-role">{t("View only")}</small>
                  )}
                </span>
                <button className="sign-out" type="button" onClick={signOut}>
                  {t("Sign out")}
                </button>
              </div>
            )}
          </aside>

          <MenuDecor />

          {/* The key replays the short fade-in on every page change. */}
          <main className="main-content" id="main-content" tabIndex={-1} key={pathname}>
            <PageDecor />
            {demo && <DemoNotice />}
            <PageIconContext value={current?.icon}>{children}</PageIconContext>
          </main>

          {/* Phones: the pages used most, a thumb away; "More" opens the full menu. */}
          {!noWedding && (
            <nav className="tab-bar" aria-label={t("Quick links")}>
              {tabs.map((item) => {
                const active = item.href === current?.href;
                return (
                  <PlannerLink
                    key={item.href}
                    href={item.href}
                    className={active ? "active" : undefined}
                    aria-current={active ? "page" : undefined}
                  >
                    <NavIcon name={item.icon} />
                    <span>{item.label}</span>
                  </PlannerLink>
                );
              })}
              <button
                type="button"
                className={menuOpen ? "active" : undefined}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen(true)}
              >
                <NavIcon name="menu" />
                <span>{t("More")}</span>
              </button>
            </nav>
          )}
        </div>
      </ToastProvider>
    </PlannerProvider>
  );
}
