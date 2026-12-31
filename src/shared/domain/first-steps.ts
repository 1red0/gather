/** What a new wedding starts with, in the order it makes sense to do it. */
export const FIRST_STEPS = ["date", "restaurant", "guests", "partner", "invitation", "tasks"] as const;
export type FirstStep = (typeof FIRST_STEPS)[number];

export interface FirstSteps {
  /** The ones that are done: the app sees it by itself. */
  done: FirstStep[];
  /** The couple put the list away. */
  hidden: boolean;
}
