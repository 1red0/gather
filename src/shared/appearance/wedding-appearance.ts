/** The wedding's colours, look, lettering and material as saved on the server, kept level with what this browser shows. */
import type { Lettering, Look, Material, Palette } from "@/shared/domain/enums";

import { api } from "@/shared/client/api";
import {
  showLettering,
  showLook,
  showMaterial,
  showPalette,
  shownLettering,
  shownLook,
  shownMaterial,
  shownPalette,
} from "./theme";

/** One such setting: `name` is both its address and its field. */
function weddingSetting<T extends string>(name: string, shown: () => T, show: (value: T) => void) {
  const path = `/api/v1/${name}`;
  /** Counts the picks made here, so a slower answer never puts back an older choice. */
  let picks = 0;
  let lastSave: Promise<unknown> = Promise.resolve();

  /** Shows what is saved: it may have changed on another device, or by an undo. */
  async function load(): Promise<void> {
    const before = picks;
    const saved = await api<Record<string, T>>(path);
    if (before === picks) show(saved[name]);
  }

  /**
   * Shows a choice at once, then saves it for everyone. Saves go one after the
   * other, so the last pick wins; when one fails, the saved choice comes back.
   * Resolves to the history entry to undo it by, or null when nothing changed.
   */
  async function pick(value: T): Promise<number | null> {
    const mine = ++picks;
    const previous = shown();
    show(value);
    const save = lastSave.then(() =>
      api<{ change_id: number | null }>(path, { method: "PUT", body: { [name]: value } }),
    );
    lastSave = save.catch(() => {});
    try {
      return (await save).change_id;
    } catch (error) {
      if (mine === picks) await load().catch(() => show(previous));
      throw error;
    }
  }

  return { load, pick };
}

export const { load: loadPalette, pick: pickPalette } = weddingSetting<Palette>("palette", shownPalette, showPalette);
export const { load: loadLook, pick: pickLook } = weddingSetting<Look>("look", shownLook, showLook);

export const { load: loadLettering, pick: pickLettering } = weddingSetting<Lettering>(
  "lettering",
  shownLettering,
  showLettering,
);
export const { load: loadMaterial, pick: pickMaterial } = weddingSetting<Material>(
  "material",
  shownMaterial,
  showMaterial,
);

/** All of them, for a page that has just opened. */
export const loadAppearance = () => Promise.all([loadPalette(), loadLook(), loadLettering(), loadMaterial()]);
