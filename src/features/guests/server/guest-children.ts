import { refuse } from "@/shared/errors";
import { HttpError } from "@/server/http";
import { childMenusFor, MAX_CHILDREN, type ChildMenu } from "@/shared/domain/enums";

const CHILDREN_MISMATCH = "Give one menu for each child";

/**
 * The children's menus after a change: given menus set the number of
 * children; a number alone keeps the menus already chosen and gives new
 * children the children's menu. Undefined when neither is given.
 */
export function changedChildMenus(
  current: readonly ChildMenu[],
  count?: number,
  menus?: ChildMenu[],
): ChildMenu[] | undefined {
  if (!menus) return count === undefined ? undefined : childMenusFor(count, current);
  if (count !== undefined && count !== menus.length) throw new HttpError(422, CHILDREN_MISMATCH);
  return menus;
}

/** Refuses more children than a guest and their plus-one may bring together; none is ever dropped to make them fit. */
export function ensureChildrenFit(total: number): void {
  if (total > MAX_CHILDREN) throw refuse(422, "tooManyChildren", { total, most: MAX_CHILDREN });
}
