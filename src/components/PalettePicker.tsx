"use client";

import { useSyncExternalStore } from "react";

import { onThemeChoice, shownPalette } from "@/lib/client/theme";
import { PALETTES, type Palette } from "@/lib/domain/enums";
import { translator } from "@/lib/i18n";
import { paletteColors } from "@/lib/palette";

import { useLanguage } from "./Language";

const NAMES: Record<Palette, string> = { green: "Green", blue: "Blue", red: "Red", orange: "Orange" };

/** One swatch per palette, in its own light colours whatever the page shows now. */
export function PalettePicker({ labelledBy, onPick }: { labelledBy: string; onPick: (palette: Palette) => void }) {
  const t = translator(useLanguage().lang);
  const chosen = useSyncExternalStore(onThemeChoice, shownPalette, () => null);
  return (
    <div className="palette-picker" role="radiogroup" aria-labelledby={labelledBy}>
      {PALETTES.map((palette) => {
        const colours = paletteColors(palette);
        return (
          <button
            key={palette}
            type="button"
            role="radio"
            aria-checked={chosen === palette}
            onClick={() => onPick(palette)}
          >
            <span className="palette-swatch" aria-hidden="true">
              <span style={{ background: colours.forest }} />
              <span style={{ background: colours.leaf }} />
              <span style={{ background: colours.lime }} />
            </span>
            {t(NAMES[palette])}
          </button>
        );
      })}
    </div>
  );
}
