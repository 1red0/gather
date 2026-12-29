/** The wedding's colours, look, lettering and material as saved on the server, kept level with what this browser shows. */
import type { Lettering, Look, Material, Palette } from "@/shared/domain/enums";

import { api } from "@/shared/client/api";
import { doNothing } from "@/shared/nothing";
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

  /** Called before asking the server: shows its answer, unless something was picked here in between. */
  function awaiting(): (saved: Partial<Record<string, T>>) => void {
    const before = picks;
    return (saved) => {
      const value = saved[name];
      if (before === picks && value !== undefined) show(value);
    };
  }

  /** Shows what is saved: it may have changed on another device, or by an undo. */
  async function load(): Promise<void> {
    const showSaved = awaiting();
    showSaved(await api<Record<string, T>>(path));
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
    lastSave = save.catch(doNothing);
    try {
      return (await save).change_id;
    } catch (error) {
      if (mine === picks) await load().catch(() => show(previous));
      throw error;
    }
  }

  return { awaiting, load, pick };
}

const paletteSetting = weddingSetting<Palette>("palette", shownPalette, showPalette);
const lookSetting = weddingSetting<Look>("look", shownLook, showLook);
const letteringSetting = weddingSetting<Lettering>("lettering", shownLettering, showLettering);
const materialSetting = weddingSetting<Material>("material", shownMaterial, showMaterial);

export const { load: loadPalette, pick: pickPalette } = paletteSetting;
export const { load: loadLook, pick: pickLook } = lookSetting;
export const { load: loadLettering, pick: pickLettering } = letteringSetting;
export const { load: loadMaterial, pick: pickMaterial } = materialSetting;

/** What `/api/v1/appearance` answers. */
interface Appearance {
  palette: Palette;
  look: Look;
  lettering: Lettering;
  material: Material;
}

/** All of them, in one request, for a page that has just opened. */
export async function loadAppearance(): Promise<void> {
  const [palette, look, lettering, material] = [
    paletteSetting.awaiting(),
    lookSetting.awaiting(),
    letteringSetting.awaiting(),
    materialSetting.awaiting(),
  ];
  const saved = await api<Appearance>("/api/v1/appearance");
  palette({ palette: saved.palette });
  look({ look: saved.look });
  lettering({ lettering: saved.lettering });
  material({ material: saved.material });
}
