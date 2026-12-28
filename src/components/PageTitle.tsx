"use client";

import { createContext, useContext, type ReactNode } from "react";

import { NavIcon } from "./Icons";

/** The open page's icon in the menu; the planner shell provides it. */
export const PageIconContext = createContext<string | undefined>(undefined);

/** A page's main title, after the same icon the menu shows for that page. */
export function PageTitle({ id, children }: { id: string; children: ReactNode }) {
  const icon = useContext(PageIconContext);
  return (
    <h1 id={id} className="page-title">
      {icon && <NavIcon name={icon} />}
      <span>{children}</span>
    </h1>
  );
}

/** A panel's or a group's h2, with an icon for what it is about. */
export function PanelTitle({ icon, id, children }: { icon: string; id?: string; children: ReactNode }) {
  return (
    <h2 id={id} className="panel-title">
      <NavIcon name={icon} />
      <span>{children}</span>
    </h2>
  );
}
