import { Fragment } from "react";

import { t, tn } from "@/shared/i18n";

import { itemKey, type Item } from "../../model/room/items";
import type { Aisle, Problems } from "../../model/room/overlaps";
import { metres } from "../../model/room/sizes";
import { itemName, type Named } from "../../model/room/spoken";

/** More names than this are counted instead. */
const NAMES_SHOWN = 6;

interface ProblemsProps {
  problems: Problems;
  aisle: Aisle | null;
  named: Named;
  /** Selects one of them on the plan. */
  onShow: (item: Item) => void;
}

/** One thing that is wrong, and which tables and items it is about. */
function ProblemLine({
  text,
  items,
  named,
  onShow,
}: Pick<ProblemsProps, "named" | "onShow"> & { text: string; items: Item[] }) {
  if (!items.length) return null;
  const more = items.length - NAMES_SHOWN;
  return (
    <p className="room-warning">
      {text}{" "}
      {items.slice(0, NAMES_SHOWN).map((item, index) => (
        <Fragment key={itemKey(item)}>
          {index > 0 && ", "}
          <button className="link-button" type="button" onClick={() => onShow(item)}>
            {itemName(item, named)}
          </button>
        </Fragment>
      ))}
      {more > 0 && ` ${tn(more, "and {n} more", "and {n} more")}`}
    </p>
  );
}

/** Under the plan, so it doesn't move the plan as it changes: what is wrong, by name, and how narrow the narrowest way between two tables is. */
export function RoomProblems({ problems: { overlapping, outside, blocking }, aisle, ...list }: ProblemsProps) {
  const between = aisle?.between.map((id) => itemName({ type: "table", id }, list.named)).join(" – ");
  return (
    <div className="room-problems" role="status">
      <ProblemLine text={t("Overlapping:")} items={overlapping.map(({ item }) => item)} {...list} />
      <ProblemLine text={t("Out of the room:")} items={outside} {...list} />
      <ProblemLine text={t("Blocking the entrance:")} items={blocking} {...list} />
      {aisle && between && (
        <p>
          {t("Narrowest way between tables: {space} m ({tables}). People need about 0.9 m.", {
            space: metres(Math.max(0, aisle.space)),
            tables: between,
          })}
        </p>
      )}
    </div>
  );
}
