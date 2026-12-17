"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { resourceKeys, resources } from "@/lib/client/resources";

import { IconLibrary, NavIcon } from "./Icons";
import { PlannerProvider } from "./PlannerContext";
import { ToastProvider } from "./Toast";

const navigation = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
  { href: "/expenses", label: "Expenses", icon: "expenses" },
  ...resourceKeys.map((key) => ({ href: `/${key}`, label: resources[key].navLabel, icon: resources[key].icon })),
];

export function PlannerShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const current = navigation.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
  const section = current?.href.slice(1) as keyof typeof resources | undefined;
  const sectionTitle = section && section in resources ? resources[section].title : current?.label;

  return (
    <PlannerProvider>
      <ToastProvider>
        <IconLibrary />
        <div className="app-shell">
          <aside className="sidebar" aria-label="Main navigation">
            <Link className="brand" href="/dashboard" aria-label="Gather home">
              <span className="brand-mark" aria-hidden="true">G</span>
              <span className="brand-name">gather<span>.</span></span>
            </Link>
            <div className="event-label">YOUR CELEBRATION</div>
            <p className="event-name">The wedding plan</p>
            <nav className="primary-nav">
              {navigation.map((item) => {
                const active = item === current;
                return (
                  <Link key={item.href} href={item.href} className={active ? "active" : undefined} aria-current={active ? "page" : undefined}>
                    <NavIcon name={item.icon} /> {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="sidebar-note">
              <span className="note-dot" aria-hidden="true" />
              <span>One good plan<br />at a time.</span>
            </div>
          </aside>

          <main className="main-content">
            <header className="topbar">
              <div className="breadcrumb">
                <span>PLANNING</span>
                <span className="breadcrumb-slash">/</span>
                <span>{(sectionTitle ?? "").toUpperCase()}</span>
              </div>
              <div className="topbar-right">
                <span className="api-indicator" aria-hidden="true" />
                <span>Workspace</span>
              </div>
            </header>
            {children}
          </main>
        </div>
      </ToastProvider>
    </PlannerProvider>
  );
}
