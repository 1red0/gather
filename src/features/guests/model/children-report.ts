/**
 * Children and their parents: which invitations bring children, how many,
 * what each child eats and where they sit. Shared by the dashboard and the
 * children report (PDF).
 */
import type { Guest } from "@/shared/domain/records";
import { answerFor, buildParties, childMenusOf, childrenOf, type ChildMenu } from "@/features/seating/model/seating";
import { itemAt } from "@/shared/item-at";

/** "ceremony": not at the party, but at a ceremony (no menus needed). */
export type RsvpStatus = "yes" | "ceremony" | "no" | "pending";

export interface ChildrenFamily {
  key: number;
  /** The guest the children are recorded on, then their partner. */
  parents: Guest[];
  /** The invitation's answer: the guest holding the children's. */
  status: RsvpStatus;
  tableId: number | null;
  children: number;
  /** Each child's menu, in order. */
  menus: ChildMenu[];
}

export interface ChildrenReport {
  families: ChildrenFamily[];
  /** Children by their parents' answer; coming counts those at a ceremony only too. */
  coming: number;
  /** Of those coming, at a ceremony only (no menu). */
  ceremonyOnly: number;
  awaiting: number;
  notComing: number;
  /** Menus for the children who are coming. */
  menus: Record<ChildMenu, number>;
  /** Children of guests who have not replied, by menu: still to be confirmed. */
  awaitingMenus: Record<ChildMenu, number>;
}

const STATUS_ORDER: Record<RsvpStatus, number> = { yes: 0, ceremony: 1, pending: 2, no: 3 };

export const statusOf = (guest: Guest): RsvpStatus => {
  if (guest.rsvp_status === "yes") return "yes";
  if (answerFor(guest, "church") === "yes" || answerFor(guest, "city_hall") === "yes") return "ceremony";
  return guest.rsvp_status === "no" ? "no" : "pending";
};

/** Every invitation with children: coming first, then awaiting a reply, then not coming; by name within each. */
export function buildChildrenReport(guests: Guest[]): ChildrenReport {
  const families: ChildrenFamily[] = [];
  for (const party of buildParties(guests)) {
    // Children are recorded on one guest of the pair; that guest's answer counts.
    const withChildren = party.members.filter((member) => childrenOf(member) > 0);
    if (!withChildren.length) continue;
    const holder = itemAt(withChildren, 0);
    families.push({
      key: party.key,
      parents: [holder, ...party.members.filter((member) => member !== holder)],
      status: statusOf(holder),
      tableId: party.tableId,
      children: withChildren.reduce((sum, member) => sum + childrenOf(member), 0),
      menus: withChildren.flatMap(childMenusOf),
    });
  }
  families.sort(
    (a, b) =>
      STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
      itemAt(a.parents, 0).name.localeCompare(itemAt(b.parents, 0).name),
  );

  const sum = (status: RsvpStatus) =>
    families.filter((family) => family.status === status).reduce((total, family) => total + family.children, 0);
  const menusFor = (status: RsvpStatus) => {
    const counts: Record<ChildMenu, number> = { child: 0, vegetarian: 0 };
    for (const family of families) if (family.status === status) for (const menu of family.menus) counts[menu]++;
    return counts;
  };
  return {
    families,
    coming: sum("yes") + sum("ceremony"),
    ceremonyOnly: sum("ceremony"),
    awaiting: sum("pending"),
    notComing: sum("no"),
    menus: menusFor("yes"),
    awaitingMenus: menusFor("pending"),
  };
}

/** Parents' names, "Ana Pop & Dan Pop". */
export const parentNames = (family: ChildrenFamily) => family.parents.map((parent) => parent.name).join(" & ");
