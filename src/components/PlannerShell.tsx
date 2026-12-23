"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";

import { api } from "@/lib/client/api";
import { resource, type ResourceKey } from "@/lib/client/resources";
import { loadPalette } from "@/lib/client/wedding-palette";
import type { ReceiptAccess, UserRole } from "@/lib/domain/enums";
import { t } from "@/lib/i18n";

import { CurrencySwitch } from "./CurrencySwitch";
import { IconLibrary, NavIcon } from "./Icons";
import { QuickSwitches } from "./QuickSwitches";
import { PlannerProvider } from "./PlannerContext";
import { ToastProvider } from "./Toast";

interface NavItem {
  href: string;
  label: string;
  icon: string;
  /** Only shown to admins. */
  adminsOnly?: boolean;
}

const resourceItem = (key: ResourceKey): NavItem => ({ href: `/${key}`, label: resource(key).navLabel, icon: resource(key).icon });

/** The menu, in the current language. */
const buildNavigation = (): Array<{ title: string; items: NavItem[] }> => [
  {
    title: t("Overview"),
    items: [
      { href: "/dashboard", label: t("Dashboard"), icon: "dashboard" },
      { href: "/event", label: t("The event"), icon: "event" },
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
    items: (["venues", "attires", "decorations", "entertainments", "photo-videos", "other-expenses"] as const).map(resourceItem),
  },
  {
    title: t("Records"),
    items: [{ href: "/history", label: t("History"), icon: "history" }],
  },
  {
    title: t("Account"),
    items: [
      { href: "/members", label: t("Members"), icon: "members", adminsOnly: true },
      { href: "/settings", label: t("Settings"), icon: "settings" },
    ],
  },
];

/** The bottom bar on phones: short labels for the pages used most. */
const buildTabs = (): NavItem[] => [
  { href: "/dashboard", label: t("Dashboard"), icon: "dashboard" },
  { href: "/guests", label: resource("guests").navLabel, icon: resource("guests").icon },
  { href: "/seating", label: t("Tables"), icon: "seating" },
  { href: "/expenses", label: t("Budget"), icon: "expenses" },
];

interface Account {
  username: string;
  role: UserRole;
  receipts: ReceiptAccess;
}

export function PlannerShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [navigation] = useState(buildNavigation);
  const [tabs] = useState(buildTabs);
  const current = navigation.flatMap((group) => group.items).find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
  const [user, setUser] = useState<Account | null>(null);
  const username = user?.username ?? null;
  const readOnly = user?.role === "viewer";
  const isAdmin = user?.role === "admin";
  const [menuOpen, setMenuOpen] = useState(false);
  // Close the phone menu whenever the page changes.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMenuOpen(false);
  }

  const loadAccount = useCallback(() => {
    api<Account>("/api/auth/me")
      .then(setUser)
      .catch(() => {
        // A 401 already redirected to the login page.
      });
  }, []);
  useEffect(loadAccount, [loadAccount]);

  // This browser shows the colours it saw last; get the wedding's current ones.
  useEffect(() => {
    loadPalette().catch(() => {});
  }, []);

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

  return (
    <PlannerProvider canEdit={user !== null && !readOnly} isAdmin={isAdmin} receipts={user?.receipts ?? "none"} username={username} reloadAccount={loadAccount}>
      <ToastProvider>
        <IconLibrary />
        <div className={`app-shell${menuOpen ? " menu-open" : ""}`}>
          <a className="skip-link" href="#main-content">{t("Skip to content")}</a>
          <header className="mobile-bar">
            <button className="menu-button" type="button" aria-label={t("Open menu")} aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}>
              <NavIcon name="menu" />
            </button>
            <Link className="brand" href="/dashboard" aria-label={t("Gather home")}>
              <span className="brand-mark" aria-hidden="true">G</span>
              <span className="brand-name">gather<span>.</span></span>
            </Link>
            <span className="mobile-title">{current?.label}</span>
          </header>
          <div className="nav-backdrop" aria-hidden="true" onClick={() => setMenuOpen(false)} />

          <aside className="sidebar" aria-label={t("Main navigation")}>
            <Link className="brand" href="/dashboard" aria-label={t("Gather home")}>
              <span className="brand-mark" aria-hidden="true">G</span>
              <span className="brand-name">gather<span>.</span></span>
            </Link>
            <nav className="primary-nav">
              {navigation.map((group) => (
                <div className="nav-group" key={group.title}>
                  <p className="nav-group-title">{group.title}</p>
                  {group.items.filter((item) => !item.adminsOnly || isAdmin).map((item) => {
                    const active = item === current;
                    return (
                      <Link key={item.href} href={item.href} className={active ? "active" : undefined} aria-current={active ? "page" : undefined}>
                        <NavIcon name={item.icon} /> {item.label}
                      </Link>
                    );
                  })}
                </div>
              ))}
            </nav>
            <QuickSwitches className="sidebar-switches">
              <CurrencySwitch />
            </QuickSwitches>
            <div className="sidebar-user">
              <span className="user-avatar" aria-hidden="true">{username?.[0]?.toUpperCase() ?? "·"}</span>
              <span className="user-name">
                {username ?? "…"}
                {readOnly && <small className="user-role">{t("View only")}</small>}
              </span>
              <button className="sign-out" type="button" onClick={signOut}>
                {t("Sign out")}
              </button>
            </div>
          </aside>

          {/* The key replays the short fade-in on every page change. */}
          <main className="main-content" id="main-content" tabIndex={-1} key={pathname}>{children}</main>

          {/* Phones: the pages used most, a thumb away; "More" opens the full menu. */}
          <nav className="tab-bar" aria-label={t("Quick links")}>
            {tabs.map((item) => {
              const active = item.href === current?.href;
              return (
                <Link key={item.href} href={item.href} className={active ? "active" : undefined} aria-current={active ? "page" : undefined}>
                  <NavIcon name={item.icon} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <button type="button" className={menuOpen ? "active" : undefined} aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}>
              <NavIcon name="menu" />
              <span>{t("More")}</span>
            </button>
          </nav>
        </div>
      </ToastProvider>
    </PlannerProvider>
  );
}
