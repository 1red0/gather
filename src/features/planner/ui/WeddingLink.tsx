import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";
import { usePlanner } from "@/shared/ui/PlannerContext";

import type { KnownAccount } from "../hooks/useAccount";
import type { NavItem } from "../model/navigation";
import { NavLink } from "./NavLink";

/** The open wedding's name above the menu, a link to the weddings; in the demo there is only the one. */
export function WeddingLink({
  item,
  active,
  account: { wedding, noWedding },
}: {
  item: NavItem;
  active: boolean;
  account: KnownAccount;
}) {
  const { demo } = usePlanner();
  if (demo)
    return (
      <p className="wedding-link">
        <NavIcon name="rings" />
        <span>{wedding?.name ?? "…"}</span>
      </p>
    );
  return (
    <NavLink
      className="wedding-link"
      href={item.href}
      active={active}
      label={wedding ? t("Weddings, now open: {name}", { name: wedding.name }) : t("Weddings")}
    >
      <NavIcon name="rings" />
      <span>{wedding?.name ?? (noWedding ? t("Weddings") : "…")}</span>
      <NavIcon name="switch" />
    </NavLink>
  );
}
