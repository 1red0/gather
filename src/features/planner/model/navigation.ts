import { type ResourceKey } from "@/features/records/model/resource-config";
import { resource } from "@/features/records/model/resources";
import { t } from "@/shared/i18n";

export interface NavItem {
  href: string;
  label: string;
  icon: string;
  /** Only shown to admins. */
  adminsOnly?: boolean;
  /** Only shown to who sees the budget. */
  aboutMoney?: boolean;
  /** Works without a wedding too. */
  anyWedding?: boolean;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

const resourceItem = (key: ResourceKey): NavItem => ({
  href: `/${key}`,
  label: resource(key).navLabel,
  icon: resource(key).icon,
});

/** The menu's groups of pages. */
const buildGroups = (): NavGroup[] => [
  {
    title: t("Overview"),
    items: [
      { href: "/dashboard", label: t("Dashboard"), icon: "dashboard" },
      { href: "/event", label: t("The event"), icon: "event" },
      { href: "/calendar", label: t("Calendar"), icon: "calendar" },
      resourceItem("tasks"),
      { href: "/expenses", label: t("Budget"), icon: "expenses", aboutMoney: true },
    ],
  },
  {
    title: t("People"),
    items: [
      resourceItem("guests"),
      { href: "/invitation", label: t("The invitation"), icon: "invitations" },
      { href: "/seating", label: t("Tables & seating"), icon: "seating" },
    ],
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
  { href: "/expenses", label: t("Budget"), icon: "expenses", aboutMoney: true },
];

export interface Menu {
  groups: NavGroup[];
  weddings: NavItem;
  accounts: NavItem;
  tabs: NavItem[];
}

/** Every link of the frame, in the current language. */
export const buildMenu = (): Menu => ({
  groups: buildGroups(),
  weddings: buildWeddings(),
  accounts: buildAccounts(),
  tabs: buildTabs(),
});

/** The link of the page at an address. */
export const currentItem = ({ groups, weddings, accounts }: Menu, pathname: string): NavItem | undefined =>
  [weddings, accounts, ...groups.flatMap((group) => group.items)].find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );

interface Viewer {
  isAdmin: boolean;
  seesBudget: boolean;
  noWedding: boolean;
}

/** The links someone sees: admins have a page more, and without a wedding only their account's are left. */
export const shownItems = (items: NavItem[], who: Viewer): NavItem[] =>
  items.filter(
    (item) =>
      (!item.adminsOnly || who.isAdmin) &&
      (!item.aboutMoney || who.seesBudget) &&
      (!who.noWedding || Boolean(item.anyWedding)),
  );

export const shownGroups = (groups: NavGroup[], who: Viewer): NavGroup[] =>
  groups.map((group) => ({ ...group, items: shownItems(group.items, who) })).filter((group) => group.items.length > 0);
