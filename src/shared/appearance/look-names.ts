import type { Lettering, Look, Material } from "@/shared/domain/enums";

/** The looks in English, as t() takes them. */
export const LOOK_NAMES: Record<Look, string> = {
  "vine-numbers": "Vines and growing numbers",
  vine: "Vines",
  leaves: "Heart leaves",
  numbers: "Growing numbers",
  "save-the-date": "Save the Date",
  plain: "Plain",
};

/** How much of the app can be in calligraphic letters, likewise. */
export const LETTERING_NAMES: Record<Lettering, string> = {
  simple: "Simple letters",
  script: "Calligraphic titles",
  "script-more": "More calligraphic text",
  "script-all": "All text calligraphic",
};

/** What the pages can look made of, likewise. */
export const MATERIAL_NAMES: Record<Material, string> = {
  smooth: "Smooth",
  watercolour: "Watercolour",
};
