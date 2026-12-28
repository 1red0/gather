import type { Lettering, Look } from "@/lib/domain/enums";

/** The looks in English, as t() takes them. */
export const LOOK_NAMES: Record<Look, string> = {
  "vine-numbers": "Vines and growing numbers",
  vine: "Vines",
  leaves: "Heart leaves",
  numbers: "Growing numbers",
  "save-the-date": "Save the Date",
  plain: "Plain",
};

/** What titles can be written in, likewise. */
export const LETTERING_NAMES: Record<Lettering, string> = {
  simple: "Simple letters",
  script: "Calligraphic letters",
};
