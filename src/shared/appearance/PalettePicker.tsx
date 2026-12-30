"use client";

import { useSyncExternalStore } from "react";

import { onThemeChoice, shownPalette } from "./theme";
import { PALETTES, type Palette } from "@/shared/domain/enums";
import { translator } from "@/shared/i18n";
import { paletteColors } from "./palette";

import { useLanguage } from "./Language";
import { RadioGroup } from "@/shared/ui/RadioGroup";

const NAMES: Record<Palette, string> = { green: "Green", blue: "Blue", red: "Red", orange: "Orange" };

/** Three stripes in the light colours of a palette. */
export function PaletteStripes({ palette, className }: { palette: Palette; className: string }) {
  const colours = paletteColors(palette);
  return (
    <span className={className} aria-hidden="true">
      <span style={{ background: colours.forest }} />
      <span style={{ background: colours.leaf }} />
      <span style={{ background: colours.lime }} />
    </span>
  );
}

/** One swatch per palette, in its own light colours whatever the page shows now. */
export function PalettePicker({ labelledBy, onPick }: { labelledBy: string; onPick: (palette: Palette) => void }) {
  const t = translator(useLanguage().lang);
  const chosen = useSyncExternalStore(onThemeChoice, shownPalette, () => null);
  return (
    <RadioGroup
      className="palette-picker"
      aria-labelledby={labelledBy}
      chosen={chosen}
      onPick={onPick}
      options={PALETTES.map((palette) => ({
        value: palette,
        content: (
          <>
            <PaletteStripes className="palette-swatch" palette={palette} />
            {t(NAMES[palette])}
          </>
        ),
      }))}
    />
  );
}
