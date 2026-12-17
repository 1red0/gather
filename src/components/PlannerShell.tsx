"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { api } from "@/lib/client/api";
import { resources, type ResourceKey } from "@/lib/client/resources";

import { IconLibrary, NavIcon } from "./Icons";
import { PlannerProvider } from "./PlannerContext";
import { ToastProvider } from "./Toast";

interface NavItem {
  href: string;
  label: string;
  icon: string;
}

const resourceItem = (key: ResourceKey): NavItem => ({ href: `/${key}`, label: resources[key].navLabel, icon: resources[key].icon });

const navigation: Array<{ title: string; items: NavItem[] }> = [
  {
    title: "Overview",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
      resourceItem("tasks"),
      { href: "/expenses", label: "Budget", icon: "expenses" },
    ],
  },
  {
    title: "People",
    items: [resourceItem("guests"), { href: "/seating", label: "Seating plan", icon: "seating" }, resourceItem("tables")],
  },
  {
    title: "Vendors",
    items: (["venues", "attires", "decorations", "entertainments", "photo-videos"] as const).map(resourceItem),
  },
  {
    title: "Records",
    items: [{ href: "/history", label: "History", icon: "history" }],
  },
];
const allItems = navigation.flatMap((group) => group.items);

export function PlannerShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const current = allItems.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
  const [username, setUsername] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  // Close the phone menu whenever the page changes.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMenuOpen(false);
  }

  useEffect(() => {
    api<{ username: string }>("/api/auth/me")
      .then((user) => setUsername(user.username))
      .catch(() => {
        // A 401 already redirected to the login page.
      });
  }, []);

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
    <PlannerProvider>
      <ToastProvider>
        <IconLibrary />
        <div className={`app-shell${menuOpen ? " menu-open" : ""}`}>
          <header className="mobile-bar">
            <button className="menu-button" type="button" aria-label="Open menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}>
              <NavIcon name="menu" />
            </button>
            <Link className="brand" href="/dashboard" aria-label="Gather home">
              <span className="brand-mark" aria-hidden="true">G</span>
              <span className="brand-name">gather<span>.</span></span>
            </Link>
            <span className="mobile-title">{current?.label}</span>
          </header>
          <div className="nav-backdrop" aria-hidden="true" onClick={() => setMenuOpen(false)} />

          <aside className="sidebar" aria-label="Main navigation">
            <Link className="brand" href="/dashboard" aria-label="Gather home">
              <span className="brand-mark" aria-hidden="true">G</span>
              <span className="brand-name">gather<span>.</span></span>
            </Link>
            <nav className="primary-nav">
              {navigation.map((group) => (
                <div className="nav-group" key={group.title}>
                  <p className="nav-group-title">{group.title}</p>
                  {group.items.map((item) => {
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
            <div className="sidebar-user">
              <span className="user-avatar" aria-hidden="true">{username?.[0]?.toUpperCase() ?? "·"}</span>
              <span className="user-name">{username ?? "…"}</span>
              <button className="sign-out" type="button" onClick={signOut}>
                Sign out
              </button>
            </div>
          </aside>

          <main className="main-content">{children}</main>
        </div>
      </ToastProvider>
    </PlannerProvider>
  );
}
