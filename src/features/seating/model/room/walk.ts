import { ARROWS, type Item } from "./items";
import type { Point } from "./types";

/** Something on the plan, where it stands; a table also has its number. */
export type Stop = Item & { at: Point; number?: number };

/** What an arrow key goes to from here: the nearest thing that way, rather straight ahead than to the side. */
export function nextStop(key: string, from: Point, stops: Stop[]): Stop | null {
  const way = ARROWS[key];
  if (!way) return null;
  const further = ({ at }: Stop) => {
    const [dx, dy] = [at.x - from.x, at.y - from.y];
    const ahead = dx * way.x + dy * way.y;
    const aside = Math.abs(dx * way.y) + Math.abs(dy * way.x);
    return ahead > 0.05 ? ahead + aside * 2 : Infinity;
  };
  return stops.reduce<Stop | null>(
    (best, stop) => (further(stop) < (best ? further(best) : Infinity) ? stop : best),
    null,
  );
}

/** The table whose number starts with what is typed; the exact number first. */
export const stopNumbered = (typed: string, stops: Stop[]): Stop | undefined =>
  stops.find(({ number }) => String(number) === typed) ??
  stops.find(({ number }) => number !== undefined && String(number).startsWith(typed));
