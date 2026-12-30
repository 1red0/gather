"use client";

import { useSyncExternalStore, type ReactNode } from "react";

import { LETTERING_NAMES, MATERIAL_NAMES } from "./look-names";
import { onThemeChoice, shownLettering, shownMaterial } from "./theme";
import { LETTERINGS, MATERIALS, type Lettering, type Material } from "@/shared/domain/enums";
import { translator } from "@/shared/i18n";

import { useLanguage } from "./Language";
import { RadioGroup } from "@/shared/ui/RadioGroup";

interface PickerProps<T extends string> {
  labelledBy: string;
  onPick: (choice: T) => void;
}

/** Large cards, two in a row, each with a sample of its choice whatever the page shows now. */
function SamplePicker<T extends string>({
  labelledBy,
  onPick,
  choices,
  names,
  shown,
  sample,
}: PickerProps<T> & {
  choices: readonly T[];
  names: Record<T, string>;
  shown: () => T;
  sample: (choice: T) => ReactNode;
}) {
  const t = translator(useLanguage().lang);
  const chosen = useSyncExternalStore(onThemeChoice, shown, () => null);
  return (
    <RadioGroup
      className="look-picker is-pair"
      aria-labelledby={labelledBy}
      chosen={chosen}
      onPick={onPick}
      options={choices.map((choice) => ({
        value: choice,
        content: (
          <>
            {sample(choice)}
            {t(names[choice])}
          </>
        ),
      }))}
    />
  );
}

/** The same title, heading and text in each lettering. */
export function LetteringPicker(props: PickerProps<Lettering>) {
  const t = translator(useLanguage().lang);
  return (
    <SamplePicker
      {...props}
      choices={LETTERINGS}
      names={LETTERING_NAMES}
      shown={shownLettering}
      sample={(lettering) => (
        <span className={`look-preview lettering-${lettering}`} aria-hidden="true">
          <b>{t("Our wedding")}</b>
          <i>{t("Coming up")}</i>
          <span>{t("The guests answered.")}</span>
        </span>
      )}
    />
  );
}

/** A small card on a page, in each material. */
export function MaterialPicker(props: PickerProps<Material>) {
  return (
    <SamplePicker
      {...props}
      choices={MATERIALS}
      names={MATERIAL_NAMES}
      shown={shownMaterial}
      sample={(material) => (
        <span className={`look-preview material-${material}`} aria-hidden="true">
          <span className="material-card">
            <span />
            <span />
          </span>
        </span>
      )}
    />
  );
}
