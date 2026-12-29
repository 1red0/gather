"use client";

import { LookPicker } from "@/shared/appearance/LookPicker";
import { PalettePicker } from "@/shared/appearance/PalettePicker";
import { LetteringPicker, MaterialPicker } from "@/shared/appearance/StylePickers";
import { shownLettering, shownLook, shownMaterial, shownPalette } from "@/shared/appearance/theme";
import {
  loadLettering,
  loadLook,
  loadMaterial,
  loadPalette,
  pickLettering,
  pickLook,
  pickMaterial,
  pickPalette,
} from "@/shared/appearance/wedding-appearance";
import { t } from "@/shared/i18n";
import { SettingsRow } from "@/shared/ui/SettingsRow";

import { useSharedPick } from "../../hooks/useSharedPick";

/** The wedding's palette. */
function WeddingColours() {
  const pick = useSharedPick({
    shown: shownPalette,
    save: pickPalette,
    reload: loadPalette,
    changed: t("Wedding colours changed."),
  });
  return (
    <SettingsRow
      id="wedding-colours"
      title={t("Wedding colours")}
      hint={t("Everyone sees them: in the app, on your guests' invitations and in the PDFs.")}
    >
      <PalettePicker labelledBy="wedding-colours-title" onPick={pick} />
    </SettingsRow>
  );
}

/** The plants the app is decorated with. */
function AppLook() {
  const pick = useSharedPick({
    shown: shownLook,
    save: pickLook,
    reload: loadLook,
    changed: t("The app's look was changed."),
  });
  return (
    <SettingsRow
      id="app-look"
      title={t("The app's look")}
      hint={t("Everyone in this wedding sees it. Your guests' invitation has its own drawing.")}
    >
      <LookPicker labelledBy="app-look-title" onPick={pick} />
    </SettingsRow>
  );
}

/** How much is in calligraphic letters, with any look. */
function AppLettering() {
  const pick = useSharedPick({
    shown: shownLettering,
    save: pickLettering,
    reload: loadLettering,
    changed: t("The app's lettering was changed."),
  });
  return (
    <SettingsRow
      id="app-lettering"
      title={t("The app's lettering")}
      hint={t(
        "How much is in calligraphic letters, with any look. In the PDFs only the titles are. Everyone in this wedding sees it.",
      )}
    >
      <LetteringPicker labelledBy="app-lettering-title" onPick={pick} />
    </SettingsRow>
  );
}

/** What pages and cards look made of, with any look. */
function AppMaterial() {
  const pick = useSharedPick({
    shown: shownMaterial,
    save: pickMaterial,
    reload: loadMaterial,
    changed: t("The app's material was changed."),
  });
  return (
    <SettingsRow
      id="app-material"
      title={t("The app's material")}
      hint={t("What the pages and the cards look made of, with any look. Everyone in this wedding sees it.")}
    >
      <MaterialPicker labelledBy="app-material-title" onPick={pick} />
    </SettingsRow>
  );
}

/** How the app looks for everyone in the wedding. */
export function AppearanceRows() {
  return (
    <>
      <WeddingColours />
      <AppLook />
      <AppLettering />
      <AppMaterial />
    </>
  );
}
