"use client";

import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";
import { PlannerLink } from "@/shared/ui/PlannerLink";

/** The way to the lists of what is bought and booked. */
export function QuickLinks() {
  const links = [
    { href: "/venues", icon: "venues", label: t("Venues") },
    { href: "/attires", icon: "attire", label: t("Attire") },
    { href: "/decorations", icon: "decor", label: t("Decor") },
    { href: "/entertainments", icon: "entertainment", label: t("Entertainment") },
    { href: "/photo-videos", icon: "photo", label: t("Photo + video") },
    { href: "/other-expenses", icon: "other", label: t("Other expenses") },
  ];
  return (
    <div className="quick-links">
      <span>{t("Plan")}</span>
      {links.map(({ href, icon, label }) => (
        <PlannerLink key={href} href={href}>
          <NavIcon name={icon} />
          {label}
        </PlannerLink>
      ))}
    </div>
  );
}
