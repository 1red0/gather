/** The wedding's colours as saved on the server, kept level with what this browser shows. */
import type { Palette } from "@/lib/domain/enums";

import { api } from "./api";
import { showPalette, shownPalette } from "./theme";

/** Counts the picks made here, so a slower answer never puts back older colours. */
let picks = 0;

/** Shows the saved colours: they may have changed on another device, or by an undo. */
export async function loadPalette(): Promise<void> {
  const before = picks;
  const { palette } = await api<{ palette: Palette }>("/api/v1/palette");
  if (before === picks) showPalette(palette);
}

let lastSave: Promise<unknown> = Promise.resolve();

/**
 * Shows a palette at once, then saves it for everyone. Saves go one after the
 * other, so the last pick wins; when one fails, the saved colours come back.
 * Resolves to the history entry to undo it by, or null when nothing changed.
 */
export async function pickPalette(palette: Palette): Promise<number | null> {
  const pick = ++picks;
  const previous = shownPalette();
  showPalette(palette);
  const save = lastSave.then(() => api<{ change_id: number | null }>("/api/v1/palette", { method: "PUT", body: { palette } }));
  lastSave = save.catch(() => {});
  try {
    return (await save).change_id;
  } catch (error) {
    if (pick === picks) await loadPalette().catch(() => showPalette(previous));
    throw error;
  }
}
